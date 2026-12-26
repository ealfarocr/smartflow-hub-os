import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  doc, 
  addDoc,
  updateDoc,
  serverTimestamp,
  orderBy,
  Timestamp,
  writeBatch,
  limit,
  increment
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { Conversation, Message } from '@/types';

export class ConversationService {
  private static collectionName = 'conversations';
  private static functions = getFunctions();

  static subscribeToInbox(
    tenantId: string, 
    optionsOrCallback?: { advisorId?: string | null; isAdmin?: boolean; isAutoDistributionEnabled?: boolean } | ((conversations: Conversation[]) => void),
    maybeCallback?: (conversations: Conversation[]) => void, 
    errorCallback?: (error: any) => void
  ) {
    let options: { advisorId?: string | null; isAdmin?: boolean; isAutoDistributionEnabled?: boolean } = {};
    let callback: (conversations: Conversation[]) => void;
    let errCb: ((error: any) => void) | undefined = errorCallback;

    if (typeof optionsOrCallback === 'function') {
      callback = optionsOrCallback;
      options = { isAdmin: true };
    } else {
      options = optionsOrCallback || {};
      callback = maybeCallback || (() => {});
    }

    const mapDoc = (docSnap: any) => ({
      ...docSnap.data(),
      id: docSnap.id,
      lastMessageDate: docSnap.data().lastMessageDate instanceof Timestamp 
        ? docSnap.data().lastMessageDate.toDate().toISOString() 
        : docSnap.data().lastMessageDate,
      lastInboundDate: docSnap.data().lastInboundDate instanceof Timestamp 
        ? docSnap.data().lastInboundDate.toDate().toISOString() 
        : docSnap.data().lastInboundDate
    } as Conversation);

    // Owner o Admin: vista global del tenant
    if (options.isAdmin) {
      const q = query(
        collection(db, this.collectionName),
        where('tenantId', '==', tenantId),
        where('status', 'in', ['active', 'bot_handling']),
        orderBy('lastMessageDate', 'desc'),
        limit(150)
      );

      return onSnapshot(q, (snapshot) => {
        const conversations = snapshot.docs.map(mapDoc);
        callback(conversations);
      }, (error) => {
        console.error("Error subscribing to inbox (admin):", error);
        if (errCb) errCb(error);
      });
    }

    // Asesor: consulta acotada server-side a sus conversaciones asignadas
    let assignedList: Conversation[] = [];
    let unassignedList: Conversation[] = [];

    const emitMerged = () => {
      const mergedMap = new Map<string, Conversation>();
      assignedList.forEach(c => mergedMap.set(c.id, c));
      unassignedList.forEach(c => mergedMap.set(c.id, c));
      const list = Array.from(mergedMap.values());
      list.sort((a, b) => {
        const ta = a.lastMessageDate ? new Date(a.lastMessageDate).getTime() : 0;
        const tb = b.lastMessageDate ? new Date(b.lastMessageDate).getTime() : 0;
        return tb - ta;
      });
      callback(list);
    };

    const assignedQuery = query(
      collection(db, this.collectionName),
      where('tenantId', '==', tenantId),
      where('advisorId', '==', options.advisorId || ''),
      where('status', 'in', ['active', 'bot_handling']),
      limit(100)
    );

    const unsubAssigned = onSnapshot(assignedQuery, (snapshot) => {
      assignedList = snapshot.docs.map(mapDoc);
      emitMerged();
    }, (error) => {
      console.error("Error subscribing to assigned inbox:", error);
      if (errCb) errCb(error);
    });

    // En Modo Libre (!isAutoDistributionEnabled), el asesor también puede ver conversaciones sin asignar para tomarlas
    let unsubUnassigned: (() => void) | null = null;
    if (!options.isAutoDistributionEnabled) {
      const unassignedQuery = query(
        collection(db, this.collectionName),
        where('tenantId', '==', tenantId),
        where('advisorId', '==', ''),
        where('status', 'in', ['active', 'bot_handling']),
        limit(100)
      );

      unsubUnassigned = onSnapshot(unassignedQuery, (snapshot) => {
        unassignedList = snapshot.docs.map(mapDoc);
        emitMerged();
      }, (error) => {
        console.error("Error subscribing to unassigned inbox (free mode):", error);
        if (errCb) errCb(error);
      });
    }

    return () => {
      unsubAssigned();
      if (unsubUnassigned) unsubUnassigned();
    };
  }

  static subscribeToMessages(conversationId: string, callback: (messages: Message[]) => void, errorCallback?: (error: any) => void) {
    // orderBy 'asc' + limit trae los N mensajes MAS VIEJOS, no los recientes.
    // Se pide 'desc' (los mas nuevos primero) y se revierte el array antes de
    // mostrarlo, para que el chat no se quede congelado una vez que la
    // conversacion pasa de 100 mensajes.
    const q = query(
      collection(db, this.collectionName, conversationId, 'messages'),
      orderBy('timestamp', 'desc'),
      limit(100) // Optimization: latest 100 messages
    );

    return onSnapshot(q, (snapshot) => {
      const messages = snapshot.docs.map(doc => ({
        ...doc.data(),
        id: doc.id,
        timestamp: doc.data().timestamp instanceof Timestamp
          ? doc.data().timestamp.toDate().toISOString()
          : doc.data().timestamp
      })).reverse() as Message[];
      callback(messages);
    }, (error) => {
      console.error("Error subscribing to messages:", error);
      if (errorCallback) errorCallback(error);
    });
  }

  static async sendMessage(
    conversationId: string, 
    text: string, 
    sender: 'advisor' | 'lead', 
    tenantId?: string, 
    mediaUrl?: string | null, 
    mediaFilename?: string | null,
    templateName?: string,
    languageCode?: string,
    components?: any[],
    source: string = 'whatsapp'
  ): Promise<{ success: boolean; messageId?: string; status?: string; externalId?: string; errorMessage?: string | null } | undefined> {
    if (sender === 'lead') {
      const batch = writeBatch(db);
      const msgRef = doc(collection(db, this.collectionName, conversationId, 'messages'));
      batch.set(msgRef, {
        text,
        sender,
        direction: 'inbound',
        timestamp: serverTimestamp(),
        type: 'text'
      });
      const convRef = doc(db, this.collectionName, conversationId);
      batch.update(convRef, {
        lastMessage: text,
        lastMessageDate: serverTimestamp(),
        lastInboundDate: serverTimestamp(),
        lastMessageSender: sender,
        unreadCount: increment(1),
        updatedAt: serverTimestamp()
      });
      await batch.commit();
      return;
    }

    // ADVISOR OUTBOUND
    if (!tenantId) throw new Error('TenantId is required for advisor outbound');
    
    // Choose function based on source
    const functionName = source === 'whatsapp' ? 'sendWhatsappMessage' : 'sendMetaMessage';
    const sendFn = httpsCallable(this.functions, functionName);
    
    const result = await sendFn({
      conversationId,
      text,
      tenantId,
      source,
      ...(mediaUrl && { mediaUrl }),
      ...(mediaFilename && { mediaFilename }),
      ...(templateName && { templateName }),
      ...(languageCode && { languageCode }),
      ...(components && { components })
    });

    return result.data as { success: boolean; messageId?: string; status?: string; externalId?: string; errorMessage?: string | null };
  }

  static async markAsRead(conversationId: string) {
    const convRef = doc(db, this.collectionName, conversationId);
    await updateDoc(convRef, {
      unreadCount: 0,
      updatedAt: serverTimestamp()
    });
  }

  static async assignAgent(conversationId: string, advisorId: string) {
    const convRef = doc(db, this.collectionName, conversationId);
    await updateDoc(convRef, {
      advisorId,
      updatedAt: serverTimestamp()
    });
  }

  /**
   * Modo Libre — reclamo atómico de una conversación sin asignar. Server-
   * authoritative (Cloud Function con transacción): el primero que llama
   * gana, el resto recibe 'already-exists' (ver functions/src/index.ts).
   */
  static async claimConversation(conversationId: string) {
    const claimFn = httpsCallable(this.functions, 'claimConversation');
    const result = await claimFn({ conversationId });
    return result.data as { success: boolean; conversationId: string; advisorId: string };
  }

  static async toggleBot(conversationId: string, enabled: boolean) {
    const convRef = doc(db, this.collectionName, conversationId);
    await updateDoc(convRef, {
      botEnabled: enabled,
      updatedAt: serverTimestamp()
    });
  }

  static async createConversation(tenantId: string, data: Partial<Conversation>) {
    const docRef = await addDoc(collection(db, this.collectionName), {
      ...data,
      tenantId,
      status: 'active',
      unreadCount: data.unreadCount || 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastMessageDate: serverTimestamp()
    });
    return docRef.id;
  }

  static async seedSampleConversations(tenantId: string, advisorId: string) {
    const samples = [
      {
        contactName: 'Carlos Mendoza',
        phoneRaw: '5512345678',
        phoneE164: '+525512345678',
        phoneSearchKey: '5512345678',
        lastMessage: 'Hola, me interesa cotizar para mi casa',
        lastMessageSender: 'lead' as const,
        unreadCount: 1,
        aiSentiment: 'positive' as const,
        aiSuggestedReply: '¡Hola Carlos! Claro que sí, ¿te gustaría que agendemos una visita técnica para dimensionar tu sistema?'
      },
      {
        contactName: 'Empresa Alpha',
        phoneRaw: '8119876543',
        phoneE164: '+528119876543',
        phoneSearchKey: '8119876543',
        lastMessage: 'Gracias por la información',
        lastMessageSender: 'advisor' as const,
        unreadCount: 0,
        aiSentiment: 'neutral' as const
      }
    ];

    for (const s of samples) {
      const convId = await this.createConversation(tenantId, {
        ...s,
        advisorId,
      });
      
      // Add first message to sub-collection
      await this.sendMessage(convId, s.lastMessage, s.lastMessageSender, tenantId);

      // If last message was from lead, update lastInboundDate for the window counter
      if (s.lastMessageSender === 'lead') {
        const convRef = doc(db, this.collectionName, convId);
        await updateDoc(convRef, {
          lastInboundDate: serverTimestamp()
        });
      }
    }
  }
}
