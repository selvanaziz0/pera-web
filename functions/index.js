const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { logger } = require('firebase-functions');

initializeApp();
const db = getFirestore();

async function isBlocked(firstUid, secondUid) {
  const ids = [`${firstUid}_${secondUid}`, `${secondUid}_${firstUid}`];
  const docs = await Promise.all(ids.map(id => db.collection('blocks').doc(id).get()));
  return docs.some(doc => doc.exists);
}

async function sendToUsers({ recipientUids, authorId, title, kind, conversationId, messageId, blockedPairs = [] }) {
  const recipients = [...new Set(recipientUids)].filter(uid => uid && uid !== authorId);
  const allowed = [];
  for (const uid of recipients) {
    let blocked = false;
    for (const otherUid of blockedPairs) {
      if (otherUid && await isBlocked(otherUid, uid)) {
        blocked = true;
        break;
      }
    }
    if (!blocked) allowed.push(uid);
  }

  const tokenSnapshots = await Promise.all(allowed.map(uid =>
    db.collection('users').doc(uid).collection('fcmTokens').get()
  ));
  const tokenDocs = tokenSnapshots.flatMap(snapshot => snapshot.docs);
  const tokens = tokenDocs.map(ref => ({ ref: ref.ref, token: ref.get('token') }))
    .filter(item => typeof item.token === 'string' && item.token.length > 0);
  if (!tokens.length) return;

  for (let offset = 0; offset < tokens.length; offset += 500) {
    const batch = tokens.slice(offset, offset + 500);
    const response = await getMessaging().sendEachForMulticast({
      tokens: batch.map(item => item.token),
      notification: { title, body: kind === 'channel' ? 'Yeni bir paylaşım var.' : 'Yeni bir mesajın var.' },
      data: { kind, conversationId, messageId },
      android: { priority: 'high', notification: { channelId: 'pera_messages' } }
    });
    const stale = [];
    response.responses.forEach((result, index) => {
      if (!result.success && [
        'messaging/registration-token-not-registered',
        'messaging/invalid-registration-token'
      ].includes(result.error?.code)) stale.push(batch[index].ref.delete());
    });
    if (stale.length) await Promise.all(stale);
    logger.info('Pera push batch sent', { successCount: response.successCount, failureCount: response.failureCount });
  }
}

exports.notifyDirectMessage = onDocumentCreated(
  'conversations/{conversationId}/messages/{messageId}',
  async event => {
    const message = event.data?.data();
    const authorId = message?.authorId;
    if (!authorId) return;
    const conversationId = event.params.conversationId;
    const conversation = await db.collection('conversations').doc(conversationId).get();
    const members = conversation.get('members') || [];
    if (!members.includes(authorId)) return;
    const author = await db.collection('users').doc(authorId).get();
    const senderName = author.get('displayName') || author.get('handle') || 'Pera';
    await sendToUsers({
      recipientUids: members,
      authorId,
      title: senderName,
      kind: 'direct',
      conversationId,
      messageId: event.params.messageId,
      blockedPairs: [authorId]
    });
  }
);

exports.notifyGroupMessage = onDocumentCreated(
  'groups/{groupId}/messages/{messageId}',
  async event => {
    const message = event.data?.data();
    const authorId = message?.authorId;
    if (!authorId) return;
    const groupId = event.params.groupId;
    const group = await db.collection('groups').doc(groupId).get();
    const members = group.get('members') || [];
    if (!members.includes(authorId)) return;
    await sendToUsers({
      recipientUids: members,
      authorId,
      title: group.get('name') || 'Pera grubu',
      kind: 'group',
      conversationId: groupId,
      messageId: event.params.messageId
    });
  }
);

exports.notifyChannelPost = onDocumentCreated(
  'channels/{channelId}/posts/{postId}',
  async event => {
    const post = event.data?.data();
    const authorId = post?.authorId;
    if (!authorId) return;
    const channelId = event.params.channelId;
    const channel = await db.collection('channels').doc(channelId).get();
    const members = channel.get('members') || [];
    if (channel.get('ownerId')) members.push(channel.get('ownerId'));
    if (!members.includes(authorId)) return;
    await sendToUsers({
      recipientUids: members,
      authorId,
      title: channel.get('name') || 'Pera kanalı',
      kind: 'channel',
      conversationId: channelId,
      messageId: event.params.postId
    });
  }
);
