import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore, collection, doc, setDoc, getDoc, getDocs, query, where, orderBy, limit, onSnapshot, addDoc, deleteDoc, updateDoc, deleteField, serverTimestamp, Timestamp, writeBatch } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const cfg={apiKey:'AIzaSyC43u_aulch4eJ4rNLtR1MhYfWrqxtbPIo',authDomain:'pera-web-f5b2b.firebaseapp.com',databaseURL:'https://pera-web-f5b2b-default-rtdb.firebaseio.com',projectId:'pera-web-f5b2b',storageBucket:'pera-web-f5b2b.firebasestorage.app',messagingSenderId:'435357846561',appId:'1:435357846561:web:6b6cbbe6e86967625aa760',measurementId:'G-X3RFZR29T0'};
const app=getApps()[0]||initializeApp(cfg), auth=getAuth(app), db=getFirestore(app);
let me=null, people=[], stories=[], chatPeer=null, unsubChat=null, unsubNotifications=null, unsubConversations=[], colorIndex=0, botMessages=[];
let directConversations=[], groupConversations=[], groupInvitations=[], conversationRenderVersion=0;
let recorder=null, recordingStream=null, audioParts=[], recordingTimer=null;
let unsubCalls=null, unsubActiveCall=null, unsubRemoteCandidates=null, callPc=null, callStream=null, activeCallId=null, activeCallRole=null, pendingRemoteCandidates=[], callTimeout=null;
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const name=u=>u?.displayName||u?.handle||'Pera';
const colors=['#f1b18a','#788bc5','#67917d','#c27f9a','#c69754'];
const toast=m=>window.toast?window.toast(m):alert(m);
const followsRef=collection(db,'follows'), blocksRef=collection(db,'blocks');
const safeId=(a,b)=>[a,b].sort().join('_');
function needLogin(){if(!me){document.querySelector('#auth-button')?.click();toast(tr('login_needed_action'));return false}return true}
function locale(){return ({tr:'tr-TR',en:'en-US',ar:'ar'})[window.PeraI18n?.language]||'tr-TR'}
function timeVal(t){return t?.toDate?.()?.toLocaleString(locale(),{hour:'2-digit',minute:'2-digit'})||''}
function conversationTime(t){const date=t?.toDate?.();if(!date)return '';const now=new Date();if(date.toDateString()===now.toDateString())return date.toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit'});const yesterday=new Date(now);yesterday.setDate(now.getDate()-1);if(date.toDateString()===yesterday.toDateString())return tr('yesterday');return date.toLocaleDateString(locale(),{day:'numeric',month:'short'})}
async function loadPeople(search=''){
 if(!me)return;
 const uid=me.uid;
 try{const snap=await getDocs(query(collection(db,'users'),limit(100)));if(me?.uid!==uid)return;people=snap.docs.map(d=>({uid:d.id,...d.data()})).filter(u=>u.uid!==uid&&!u.disabled);
 const q=search.trim().toLocaleLowerCase(window.PeraI18n?.language||'tr');const filtered=people.filter(u=>`${u.handle||''} ${u.displayName||''}`.toLocaleLowerCase(window.PeraI18n?.language||'tr').includes(q));
 $('#discover-people').innerHTML=filtered.slice(0,30).map(personRow).join('')||`<p class="empty">${tr('people_not_found')}</p>`;renderSuggestions();
 }catch(e){$('#discover-people').innerHTML=`<p class="empty">${tr('people_load_error')}</p>`}
}
function personRow(u,conversation=false){return `<div class="person-row" data-user="${esc(u.uid)}"><div class="avatar" style="background:${colors[(u.uid.charCodeAt(0)||0)%colors.length]}">${esc((u.displayName||u.handle||'P')[0].toLocaleUpperCase(window.PeraI18n?.language||'tr'))}</div><div class="person-meta"><div class="author">${esc(u.displayName||u.handle||tr('user'))}</div><div class="subtle">@${esc(u.handle||'pera')}</div></div>${conversation?`<button class="primary" data-start-chat>${tr('message_action')}</button>`:`<button class="follow" data-follow="${esc(u.uid)}">${tr('follow')}</button>`}</div>`}
async function refreshFollowButtons(){if(!me)return;const ids=people.map(x=>x.uid);await Promise.all(ids.map(async uid=>{const b=document.querySelector(`[data-follow="${CSS.escape(uid)}"]`);if(!b)return;try{b.textContent=(await getDoc(doc(db,'follows',`${me.uid}_${uid}`))).exists()?tr('following'):tr('follow')}catch{}}))}
function renderSuggestions(){const target=$('#suggestions');if(!target)return;target.innerHTML=people.slice(0,4).map(u=>personRow(u)).join('');refreshFollowButtons()}
async function renderStories(){const root=$('#stories');if(!root)return;const active=stories.filter(s=>s.expiresAt?.toMillis?.()>Date.now());const mine=active.filter(s=>s.authorId===me?.uid);root.innerHTML=`<button class="story" data-create-story><div class="story-ring"><div class="avatar" style="background:#eee">${mine.length?'✦':'<span class="addmark">+</span>'}</div></div>Hikâyen</button>`+active.filter(s=>s.authorId!==me?.uid).map(s=>`<button class="story" data-view-story="${esc(s.id)}"><div class="story-ring"><div class="avatar" style="background:${colors[(s.palette||0)%colors.length]}">${esc((s.authorName||'P')[0])}</div></div>${esc(s.authorName)}</button>`).join('');}
function renderStoryViewer(s){$('#story-title').textContent=s.authorName||'Hikâye';const art=$('#story-art');art.style.background=`linear-gradient(145deg,${colors[(s.palette||0)%colors.length]},#6c587e)`;art.querySelector('.symbol').textContent=s.text||'';art.querySelector('.symbol').style.fontSize='22px';art.querySelector('.symbol').style.padding='24px';art.querySelector('.symbol').style.textAlign='center';$('#story-modal').classList.add('open')}
function initStoryModal(){const row=$('#story-swatches');if(!row)return;row.innerHTML=colors.map((c,i)=>`<button class="swatch ${i===0?'selected':''}" style="background:${c}" data-story-color="${i}" aria-label="Renk ${i+1}"></button>`).join('')}
async function loadStories(){if(!me)return;try{const snap=await getDocs(query(collection(db,'stories'),orderBy('expiresAt','desc'),limit(100)));stories=snap.docs.map(d=>({id:d.id,...d.data()}));renderStories()}catch{}}
async function toggleFollow(uid){if(!needLogin()||uid===me.uid)return;const ref=doc(db,'follows',`${me.uid}_${uid}`);try{if((await getDoc(ref)).exists())await deleteDoc(ref);else await setDoc(ref,{followerId:me.uid,followingId:uid,createdAt:serverTimestamp()});await loadPeople($('#search-input')?.value||'');renderProfile();}catch(e){toast(tr('follow_error'))}}
async function renderProfile(){if(!me)return;const uid=me.uid;try{const [following,followers]=await Promise.all([getDocs(query(followsRef,where('followerId','==',uid))),getDocs(query(followsRef,where('followingId','==',uid)))]);if(me?.uid!==uid)return;const root=$('#profile-content');if(root){const mine=(window.peraPosts||[]).filter(p=>p.authorId===uid);root.innerHTML=`<div class="profile-head"><div class="avatar" style="background:#555">${esc((name(me)[0]||'P').toLocaleUpperCase(window.PeraI18n?.language||'tr'))}</div><div><h1 class="screen-title">${esc(name(me))}</h1><div class="stats"><span><b>${mine.length}</b> ${tr('profile_posts')}</span><span><b>${followers.size}</b> ${tr('profile_followers')}</span><span><b>${following.size}</b> ${tr('profile_following')}</span></div><div class="subtle">@${esc(me.handle||uid.slice(0,8))}</div></div></div><p class="screen-intro">${tr('profile_intro')}</p><div class="profile-grid">${mine.map(p=>`<div class="art" style="background:linear-gradient(140deg,#aaa,#555)"><span class="symbol">✦</span></div>`).join('')}</div>`}}catch{}}
async function renderActivity(){
 const target=$('#notices');if(!target)return;
 if(unsubNotifications){unsubNotifications();unsubNotifications=null}
 if(!me){target.innerHTML=`<p class="empty">${tr('login_to_notifications')}</p>`;return}
 const uid=me.uid;
 try{
  const f=await getDocs(query(followsRef,where('followingId','==',uid),limit(30)));if(me?.uid!==uid)return;
  const follows=await Promise.all(f.docs.map(async d=>{const u=await getDoc(doc(db,'users',d.data().followerId));return u.exists()?{kind:'follow',createdAt:d.data().createdAt,html:`<div class="notification-row"><div class="avatar" style="background:#777">${esc((u.data().displayName||tr('user'))[0])}</div><span><b>${esc(u.data().displayName||tr('user'))}</b> ${tr('follow_notification')}</span></div>`}:null}));
  const notificationQuery=query(collection(db,'notifications'),where('recipientId','==',uid));
  unsubNotifications=onSnapshot(notificationQuery,snapshot=>{
   if(me?.uid!==uid)return;
   const activity=[...follows.filter(Boolean)];
   snapshot.docs.forEach(item=>{
    const n=item.data(),actorName=n.actorName||tr('user'),actor=esc(actorName);
    const action=tr(n.type==='like'?'like_notification':'comment_notification');
    const detail=n.type==='comment'&&n.commentText?`<div class="subtle">“${esc(n.commentText)}”</div>`:'';
    const context=n.postCaption?`<div class="subtle">Gönderin: ${esc(n.postCaption)}</div>`:'';
    activity.push({createdAt:n.createdAt,html:`<div class="notification-row"><div class="avatar" style="background:#f1b18a">${esc(actorName[0]||'P')}</div><div><b>${actor}</b> ${action}${detail}${context}</div></div>`});
   });
   activity.sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));
    target.innerHTML=activity.map(row=>row.html).join('')||`<p class="empty">${tr('no_notifications')}</p>`;
  },()=>{target.innerHTML=`<p class="empty">${tr('notifications_load_error')}</p>`});
 }catch{target.innerHTML=`<p class="empty">${tr('notifications_load_error')}</p>`}
}
window.renderSocialActivity=renderActivity;
async function ensureConversation(uid){const ref=doc(db,'conversations',safeId(me.uid,uid));let existing;try{existing=await getDoc(ref)}catch{}if(existing?.exists())return ref;await setDoc(ref,{members:[me.uid,uid].sort(),createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:''});return ref}
function tr(key,vars={}){return window.PeraI18n?.t(key,vars)||key}
const botConversationRow=()=>`<button class="conversation-row" data-open-bot><div class="avatar bot-avatar">P</div><div class="person-meta"><div class="author">${tr('test_bot')}</div><div class="subtle">${tr('bot_subtitle')}</div></div><span class="conversation-time">${tr('test')}</span></button>`;
function stopConversationStreams(){unsubConversations.forEach(stop=>stop());unsubConversations=[]}
document.addEventListener('pera:languagechange',()=>{renderConversationList().catch(()=>{});if(me){loadPeople($('#search-input')?.value||'');renderActivity();renderProfile()}if(chatPeer&&!chatPeer.bot)showChatPane(chatPeer);else if(chatPeer?.bot){showChatPane(chatPeer);drawBotMessages()}});
async function renderConversationList(){
 const root=$('#conversations');if(!root)return;
 if(!me){root.innerHTML=`<p class="empty">${tr('login_needed')}</p>`;const invites=$('#group-invitations');if(invites)invites.innerHTML='';return}
 const version=++conversationRenderVersion,search=($('#conversation-search')?.value||'').trim().toLocaleLowerCase(window.PeraI18n?.language||'tr');
 const dms=await Promise.all(directConversations.map(async item=>{
  const peer=item.data.members.find(x=>x!==me?.uid);if(!peer)return null;
  const user=people.find(p=>p.uid===peer)||await getDoc(doc(db,'users',peer)).then(s=>s.exists()?{uid:peer,...s.data()}:null);
  if(!user)return null;
  const title=user.displayName||user.handle||tr('user');
  return {type:'direct',id:peer,title,avatar:title[0]||'P',preview:item.data.lastMessage||tr('no_messages'),time:item.data.updatedAt||item.data.createdAt,search:`${title} ${user.handle||''} ${item.data.lastMessage||''}`.toLocaleLowerCase(window.PeraI18n?.language||'tr')};
 }));
 const groups=groupConversations.map(item=>({type:'group',id:item.id,title:item.name||tr('group_chat'),avatar:(item.name||'G')[0],preview:item.lastMessage||tr('no_messages'),time:item.updatedAt||item.createdAt,members:item.members||[],search:`${item.name||''} ${item.lastMessage||''}`.toLocaleLowerCase(window.PeraI18n?.language||'tr')}));
 if(version!==conversationRenderVersion)return;
 const rows=[...dms.filter(Boolean),...groups].filter(item=>!search||item.search.includes(search)).sort((a,b)=>(b.time?.toMillis?.()||0)-(a.time?.toMillis?.()||0)).map(item=>item.type==='group'
  ?`<button class="conversation-row" data-open-group data-group-id="${esc(item.id)}"><div class="avatar group-avatar">${esc(item.avatar)}</div><div class="person-meta"><div class="author">${esc(item.title)}</div><div class="subtle">${esc(item.preview)}</div></div><span class="conversation-time">${esc(conversationTime(item.time))}</span></button>`
  :`<button class="conversation-row" data-user="${esc(item.id)}" data-open-chat><div class="avatar">${esc(item.avatar)}</div><div class="person-meta"><div class="author">${esc(item.title)}</div><div class="subtle">${esc(item.preview)}</div></div><span class="conversation-time">${esc(conversationTime(item.time))}</span></button>`);
 root.innerHTML=botConversationRow()+(rows.length?rows.join(''):`<p class="empty">${tr('no_conversations')}</p>`);
 const invites=$('#group-invitations');if(invites){const pending=groupInvitations.filter(i=>i.status==='pending');invites.innerHTML=pending.length?`<h3>${tr('group_invites')}</h3>`+pending.map(i=>`<div class="invite-row"><div><b>${esc(i.groupName||tr('group_chat'))}</b><small>${tr('invite_from',{name:esc(i.inviterName||tr('user'))})}</small></div><button data-accept-group-invite="${esc(i.id)}">${tr('accept')}</button><button class="quiet" data-decline-group-invite="${esc(i.id)}" aria-label="${tr('decline')}">×</button></div>`).join(''):''}
}
async function loadConversations(){
 if(!me)return;
 const uid=me.uid;
 stopConversationStreams();directConversations=[];groupConversations=[];groupInvitations=[];
 const queryDms=query(collection(db,'conversations'),where('members','array-contains',uid));
 const queryGroups=query(collection(db,'groups'),where('members','array-contains',uid));
 const queryInvites=query(collection(db,'groupInvites'),where('inviteeId','==',uid));
 unsubConversations.push(onSnapshot(queryDms,s=>{if(me?.uid!==uid)return;directConversations=s.docs.map(d=>({id:d.id,data:d.data()}));renderConversationList().catch(()=>{})},()=>{if(me?.uid===uid)$('#conversations').innerHTML=`<p class="empty">${tr('conversations_load_error')}</p>`}));
 unsubConversations.push(onSnapshot(queryGroups,s=>{if(me?.uid!==uid)return;groupConversations=s.docs.map(d=>({id:d.id,...d.data()}));renderConversationList().catch(()=>{})},()=>{}));
 unsubConversations.push(onSnapshot(queryInvites,s=>{if(me?.uid!==uid)return;groupInvitations=s.docs.map(d=>({id:d.id,...d.data()}));renderConversationList().catch(()=>{})},()=>{}));
}
async function renderGroupCandidates(){const root=$('#group-people-list');if(!root)return;try{const [outgoing,incoming]=await Promise.all([getDocs(query(followsRef,where('followerId','==',me.uid))),getDocs(query(followsRef,where('followingId','==',me.uid)))]);const follows=new Set(outgoing.docs.map(d=>d.data().followingId)),followers=new Set(incoming.docs.map(d=>d.data().followerId));const mutual=people.filter(u=>follows.has(u.uid)&&followers.has(u.uid));root.innerHTML=mutual.map(u=>`<label class="group-candidate"><input type="checkbox" value="${esc(u.uid)}" data-group-member><span class="avatar">${esc((u.displayName||u.handle||'P')[0])}</span><span><b>${esc(u.displayName||tr('user'))}</b><small>@${esc(u.handle||'pera')}</small></span></label>`).join('')||`<p class="empty">${tr('no_group_contacts')}</p>`}catch{root.innerHTML=`<p class="empty">${tr('group_contacts_error')}</p>`}}
async function createGroup(){
 if(!needLogin())return;
 const groupName=$('#group-name-input').value.trim(),selected=[...document.querySelectorAll('[data-group-member]:checked')].map(n=>n.value);
 if(groupName.length<2||groupName.length>40){toast(tr('group_name_error'));return}
 if(selected.length<2){toast(tr('group_min_members'));return}
 if(selected.length>20){toast(tr('group_max_members'));return}
 const groupRef=doc(collection(db,'groups')),batch=writeBatch(db),memberRef=doc(groupRef,'members',me.uid);
 try{
  const groupData={name:groupName,creatorId:me.uid,members:[me.uid],createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:''};
  batch.set(groupRef,groupData);batch.set(memberRef,{uid:me.uid,groupId:groupRef.id,role:'owner',joinedAt:serverTimestamp()});
  await batch.commit();
  const inviteResults=await Promise.allSettled(selected.map(uid=>setDoc(doc(db,'groupInvites',`${groupRef.id}_${uid}`),{groupId:groupRef.id,groupName,inviteeId:uid,inviterId:me.uid,inviterName:name(me),status:'pending',createdAt:serverTimestamp()})));
  const sent=inviteResults.filter(result=>result.status==='fulfilled').length;
  if(sent<selected.length)console.warn('Bazı grup davetleri gönderilemedi',inviteResults.filter(result=>result.status==='rejected'));
  $('#group-name-input').value='';$('#create-group-modal').classList.remove('open');
  toast(sent===selected.length?tr('group_invites_sent',{count:sent}):sent?tr('group_partial_invites',{sent,total:selected.length}):tr('group_no_invites'));
 }catch(error){console.warn('Grup oluşturulamadı',error);toast(tr('group_create_error'))}
}
async function respondToGroupInvite(inviteId,accept){
 if(!needLogin())return;
 const inviteRef=doc(db,'groupInvites',inviteId);
 try{
  const inviteSnap=await getDoc(inviteRef);if(!inviteSnap.exists()||inviteSnap.data().status!=='pending')return;
  const invite=inviteSnap.data();
  if(!accept){await updateDoc(inviteRef,{status:'declined',respondedAt:serverTimestamp()});return}
  const groupRef=doc(db,'groups',invite.groupId),groupSnap=await getDoc(groupRef);if(!groupSnap.exists())throw new Error('missing group');
  const members=groupSnap.data().members||[];if(members.includes(me.uid))return;
  const batch=writeBatch(db);batch.update(inviteRef,{status:'accepted',respondedAt:serverTimestamp()});batch.update(groupRef,{members:[...members,me.uid],updatedAt:serverTimestamp()});batch.set(doc(groupRef,'members',me.uid),{uid:me.uid,groupId:invite.groupId,role:'member',joinedAt:serverTimestamp()});await batch.commit();
 }catch(error){console.warn('Grup daveti yanıtlanamadı',error);toast(tr('group_invite_error'))}
}
function showChatPane(peer){
 chatPeer=peer;$('#messages-layout').classList.add('chat-open');$('#chat-empty').hidden=true;$('#chat-view').style.display='flex';
 $('#chat-title').textContent=peer.displayName||tr('user');$('#chat-subtitle').textContent=peer.group?tr('group_member_count',{count:peer.members?.length||1}):(peer.handle?`@${peer.handle}`:tr('direct_chat'));
 $('#chat-avatar').textContent=(peer.displayName||'P')[0].toLocaleUpperCase(window.PeraI18n?.language||'tr');$('#chat-avatar').classList.toggle('group-avatar',Boolean(peer.group));
 $('#chat-thread').innerHTML='';
 document.querySelectorAll('[data-start-call]').forEach(button=>button.hidden=Boolean(peer.bot||peer.group));
 if(unsubChat){unsubChat();unsubChat=null}if(unsubCalls){unsubCalls();unsubCalls=null}
 const messageCollection=peer.group?collection(db,'groups',peer.groupId,'messages'):collection(db,'conversations',safeId(me.uid,peer.uid),'messages');
 unsubChat=onSnapshot(query(messageCollection,orderBy('createdAt','desc'),limit(40)),snap=>{
  const rows=snap.docs.slice().reverse().map(d=>{
   const m=d.data(),mine=m.authorId===me.uid,label=peer.group&&!mine?`<div class="chat-author">${esc(m.authorName||tr('user'))}</div>`:'';
   const media=m.kind==='image'?`<img class="chat-media" src="${esc(m.mediaData)}" alt="${tr('sent_photo')}">`:m.kind==='video'?`<video class="chat-media" src="${esc(m.mediaData)}" controls playsinline></video>`:m.kind==='audio'?`<audio class="chat-audio" src="${esc(m.mediaData)}" controls></audio>`:'';
   const content=m.kind?media:esc(m.text||'');
   return `<div class="chat-bubble ${mine?'mine':''}">${label}${content}<div class="chat-time">${m.kind?tr(m.kind==='audio'?'audio_message':m.kind==='video'?'video_message':'photo_message'):''} ${esc(timeVal(m.createdAt))}</div></div>`;
  });
  $('#chat-thread').innerHTML=rows.join('')||`<p class="empty">${tr('start_chat')}</p>`;$('#chat-thread').scrollTop=$('#chat-thread').scrollHeight;
 },()=>toast(tr(peer.group?'group_read_error':'direct_read_error')));
 if(!peer.group&&!peer.bot)watchIncomingCalls();
}
async function openChat(uid){
 if(!needLogin())return;
 if(activeCallId&&chatPeer?.uid!==uid){toast(tr('finish_call_first'));return}
 const u=people.find(x=>x.uid===uid)||{uid,...(await getDoc(doc(db,'users',uid))).data()};if(!u?.uid)return;
 if(!u.bot)try{await ensureConversation(uid)}catch(error){console.warn('Sohbet açılamadı',error);toast(tr('mutual_follow_required'));return}
 if(!$('#page-messages').classList.contains('active'))go('messages');
 showChatPane({...u,group:false});
}
function openGroupChat(groupId){if(activeCallId){toast(tr('finish_call_first'));return}const group=groupConversations.find(g=>g.id===groupId);if(!group||!group.members?.includes(me?.uid))return;if(!$('#page-messages').classList.contains('active'))go('messages');showChatPane({uid:groupId,groupId,group:true,members:group.members,displayName:group.name||tr('group_chat')})}
function drawBotMessages(){const thread=$('#chat-thread');thread.innerHTML=botMessages.map(m=>m.url?`<div class="chat-bubble ${m.mine?'mine':''}">${m.kind==='image'?`<img class="chat-media" src="${esc(m.url)}" alt="${tr('photo_preview')}">`:m.kind==='video'?`<video class="chat-media" src="${esc(m.url)}" controls playsinline></video>`:`<audio class="chat-audio" src="${esc(m.url)}" controls></audio>`}<div class="chat-time">${tr('preview')} · ${esc(m.time)}</div></div>`:`<div class="chat-bubble ${m.mine?'mine':''}">${esc(m.text)}<div class="chat-time">${esc(m.time)}</div></div>`).join('');thread.scrollTop=thread.scrollHeight}
function botReply(text){const t=text.toLocaleLowerCase('tr');if(/selam|merhaba|hey|sa\b/.test(t))return 'Merhaba! Ben Pera Test Botu. Mesaj yazma ve sohbet ekranını deneyebilirsin.';if(/foto|video|resim|görsel/.test(t))return 'Fotoğraf, video ve ses kontrolleri test sohbetinde önizleme yapar. Gerçek dosya gönderimi için Firebase dosya alanını etkinleştirmek gerekir.';if(/takip|hikâye|story/.test(t))return 'Takip ve yazılı hikâye özelliklerini ana sayfa ve Keşfet bölümlerinden deneyebilirsin.';if(/yardım|test|nasıl/.test(t))return 'Bu bot yalnızca sohbet arayüzünü denemek için. Botla yazışmalar bu oturumda geçici tutulur.';return 'Mesajın ekranda göründü. Sohbet arayüzü çalışıyor; ben sadece test botuyum.'}
function openBotChat(){if(!needLogin())return;if(activeCallId){toast(tr('finish_call_first'));return}showChatPane({uid:'pera-test-bot',displayName:tr('test_bot'),bot:true});if(!botMessages.length)botMessages.push({text:tr('bot_welcome'),mine:false,time:tr('now')});drawBotMessages()}
function chatParentRef(){return chatPeer?.group?doc(db,'groups',chatPeer.groupId):doc(db,'conversations',safeId(me.uid,chatPeer.uid))}
function chatMessagesRef(){return collection(chatParentRef(),'messages')}
async function sendMessage(){const text=$('#message-input').value.trim();if(!text||!chatPeer||!needLogin())return;if(chatPeer.bot){botMessages.push({text,mine:true,time:tr('now')});$('#message-input').value='';drawBotMessages();setTimeout(()=>{if(!chatPeer?.bot)return;botMessages.push({text:botReply(text),mine:false,time:tr('now')});drawBotMessages()},450);return}try{if(!chatPeer.group)await ensureConversation(chatPeer.uid);const payload={authorId:me.uid,text,createdAt:serverTimestamp(),...(chatPeer.group?{authorName:name(me)}:{})};await addDoc(chatMessagesRef(),payload);await setDoc(chatParentRef(),{updatedAt:serverTimestamp(),lastMessage:text.slice(0,80)},{merge:true});$('#message-input').value=''}catch(e){console.warn('Mesaj gönderilemedi',e);toast(tr(chatPeer.group?'group_send_error':'direct_send_error'))}}
function mediaKind(file){return file.type.startsWith('image/')?'image':file.type.startsWith('video/')?'video':file.type.startsWith('audio/')?'audio':''}
async function compactImage(file){if(!file.type.startsWith('image/')||file.size<=200*1024)return file;try{const bmp=await createImageBitmap(file),scale=Math.min(1,1280/Math.max(bmp.width,bmp.height)),canvas=document.createElement('canvas');canvas.width=Math.round(bmp.width*scale);canvas.height=Math.round(bmp.height*scale);canvas.getContext('2d').drawImage(bmp,0,0,canvas.width,canvas.height);bmp.close();for(const quality of [.82,.68,.54,.4,.28]){const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));if(blob&&blob.size<=200*1024)return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.webp',{type:'image/webp'})}}catch{}return file}
async function sendAttachment(file){
 if(!file||!chatPeer||!needLogin())return;
 const kind=mediaKind(file),allowed=['image/jpeg','image/png','image/webp','video/mp4','video/webm','audio/webm','audio/ogg','audio/mpeg','audio/mp4'];
 if(!kind||!allowed.includes(file.type))return toast(tr('unsupported_file'));
 if(file.size>200*1024)return toast(tr('file_too_large'));
 if(chatPeer.bot){botMessages.push({kind,url:URL.createObjectURL(file),mine:true,time:tr('now')});drawBotMessages();setTimeout(()=>{if(chatPeer?.bot){botMessages.push({text:tr('bot_media_reply'),mine:false,time:tr('now')});drawBotMessages()}},450);return}
 try{
  if(!chatPeer.group)await ensureConversation(chatPeer.uid);
  const mediaData=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file)});
  const payload={authorId:me.uid,text:'',kind,mediaData,mimeType:file.type,fileName:file.name.slice(0,80),createdAt:serverTimestamp(),...(chatPeer.group?{authorName:name(me)}:{})};
  await addDoc(chatMessagesRef(),payload);
  await setDoc(chatParentRef(),{updatedAt:serverTimestamp(),lastMessage:kind==='audio'?tr('audio_message'):kind==='video'?tr('video_message'):tr('photo_message')},{merge:true});
  toast(tr('file_sent'));
 }catch(e){console.error('Medya mesajı hatası',e);toast(tr(chatPeer.group?'group_send_error':'direct_send_error'))}
}
async function toggleRecording(){if(recorder?.state==='recording'){recorder.stop();return}if(!chatPeer||!needLogin())return;if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return toast('Bu tarayıcı ses kaydını desteklemiyor.');try{recordingStream=await navigator.mediaDevices.getUserMedia({audio:true});audioParts=[];recorder=new MediaRecorder(recordingStream);recorder.ondataavailable=e=>{if(e.data.size)audioParts.push(e.data)};recorder.onstop=()=>{clearTimeout(recordingTimer);recordingStream?.getTracks().forEach(t=>t.stop());recordingStream=null;$('#recording-state').textContent='';$('#record-audio').textContent='🎙 Ses kaydet';if(audioParts.length){const actualType=(recorder.mimeType||'audio/webm').split(';')[0],safeType=['audio/webm','audio/ogg','audio/mpeg','audio/mp4'].includes(actualType)?actualType:'audio/webm',blob=new Blob(audioParts,{type:actualType});sendAttachment(new File([blob],'ses-kaydi',{type:safeType}))}};recorder.start();$('#record-audio').textContent='■ Kaydı bitir';$('#recording-state').textContent='Kaydediliyor (en fazla 12 sn)…';recordingTimer=setTimeout(()=>{if(recorder?.state==='recording'){toast('Kayıt 12 saniyede durduruldu.');recorder.stop()}},12000)}catch{toast('Mikrofon izni verilmedi veya kullanılamıyor.')}}
$('#choose-media')?.addEventListener('click',()=>$('#media-input')?.click());$('#media-input')?.addEventListener('change',async e=>{const file=e.target.files?.[0];if(file)await sendAttachment(await compactImage(file));e.target.value=''});$('#record-audio')?.addEventListener('click',toggleRecording);
function currentCallRef(){return chatPeer&&me&&!chatPeer.bot&&!chatPeer.group&&activeCallId?doc(db,'conversations',safeId(me.uid,chatPeer.uid),'calls',activeCallId):null}
function setCallUi({status='',panel=false,incoming=false,connected=false,kind='audio'}={}){$('#call-panel').hidden=!panel;$('#call-status').textContent=status;$('#incoming-controls').hidden=!incoming;$('#call-videos').hidden=!(panel&&connected&&kind==='video');$('#mute-call').hidden=!connected;$('#camera-call').hidden=!(connected&&kind==='video');$('#end-call').hidden=!panel||incoming;$('#remote-video').muted=true;}
async function addRemoteCandidate(candidate){if(!callPc||!candidate)return;const value=new RTCIceCandidate({candidate:candidate.candidate,...(candidate.sdpMid!=null?{sdpMid:candidate.sdpMid}:{}),...(candidate.sdpMLineIndex!=null?{sdpMLineIndex:candidate.sdpMLineIndex}:{}),...(candidate.usernameFragment?{usernameFragment:candidate.usernameFragment}:{})});if(callPc.remoteDescription)await callPc.addIceCandidate(value);else pendingRemoteCandidates.push(value)}
async function flushRemoteCandidates(){if(!callPc?.remoteDescription)return;for(const candidate of pendingRemoteCandidates.splice(0))await callPc.addIceCandidate(candidate)}
function listenRemoteCandidates(ref,role){if(unsubRemoteCandidates)unsubRemoteCandidates();const otherSide=role==='caller'?'calleeCandidates':'callerCandidates';unsubRemoteCandidates=onSnapshot(collection(ref,otherSide),snap=>{snap.docChanges().filter(change=>change.type==='added').forEach(change=>{addRemoteCandidate(change.doc.data()).catch(error=>console.warn('ICE aday eklenemedi',error))})})}
function listenActiveCall(ref,role){if(unsubActiveCall)unsubActiveCall();unsubActiveCall=onSnapshot(ref,async snap=>{if(!snap.exists())return;const data=snap.data();if(data.status==='ended'){cleanupCall();toast('Arama sona erdi.');return}if(role==='caller'&&data.status==='active'&&data.answer&&callPc&&!callPc.remoteDescription){clearTimeout(callTimeout);callTimeout=null;try{await callPc.setRemoteDescription(new RTCSessionDescription(data.answer));await flushRemoteCandidates();setCallUi({status:'Bağlandı',panel:true,connected:true,kind:data.kind})}catch(error){console.error('Cevap SDP hatası',error);toast('Arama yanıtı alınamadı.')}}})}
function cleanupCall(){clearTimeout(callTimeout);callTimeout=null;const ref=currentCallRef();if(ref){Promise.all(['callerCandidates','calleeCandidates'].map(side=>getDocs(collection(ref,side)))).then(groups=>Promise.all(groups.flatMap(snap=>snap.docs.map(item=>deleteDoc(item.ref))))).catch(()=>{})}if(unsubRemoteCandidates){unsubRemoteCandidates();unsubRemoteCandidates=null}if(unsubActiveCall){unsubActiveCall();unsubActiveCall=null}if(callPc){callPc.onicecandidate=null;callPc.ontrack=null;callPc.close();callPc=null}if(callStream){callStream.getTracks().forEach(track=>track.stop());callStream=null}$('#local-video').srcObject=null;$('#remote-video').srcObject=null;$('#remote-audio').srcObject=null;pendingRemoteCandidates=[];activeCallId=null;activeCallRole=null;incomingCallRef=null;setCallUi()}
let incomingCallRef=null;
function bindPeerConnection(kind,ref,role,stream){callStream=stream;callPc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}]});stream.getTracks().forEach(track=>callPc.addTrack(track,stream));$('#local-video').srcObject=stream;$('#remote-audio').srcObject=null;$('#remote-video').srcObject=null;callPc.ontrack=event=>{const remote=event.streams[0]||new MediaStream([event.track]);$('#remote-audio').srcObject=remote;$('#remote-audio').play().catch(()=>{});if(kind==='video'){$('#remote-video').srcObject=remote;$('#remote-video').play().catch(()=>{})}};callPc.onicecandidate=event=>{if(!event.candidate)return;const c=event.candidate.toJSON(),payload={candidate:c.candidate,createdAt:serverTimestamp()};if(c.sdpMid!=null)payload.sdpMid=c.sdpMid;if(c.sdpMLineIndex!=null)payload.sdpMLineIndex=c.sdpMLineIndex;if(c.usernameFragment)payload.usernameFragment=c.usernameFragment;const side=role==='caller'?'callerCandidates':'calleeCandidates';addDoc(collection(ref,side),payload).catch(error=>console.warn('ICE adayı gönderilemedi',error))};callPc.onconnectionstatechange=()=>{if(callPc?.connectionState==='failed'){toast('Bağlantı kurulamadı. Bu ağda arama desteklenmeyebilir.');endCall()}};activeCallId=ref.id;activeCallRole=role;listenActiveCall(ref,role);listenRemoteCandidates(ref,role)}
async function startCall(kind){
 if(!needLogin()||!chatPeer)return;
 if(chatPeer.group)return toast(tr('group_calls_later'));
 if(chatPeer.bot)return toast('Test botuyla arama yapılamaz. Gerçek kişi sohbetini aç.');
 if(activeCallId)return toast('Önce mevcut aramayı bitir.');
 if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)return toast('Arama için güvenli bağlant (HTTPS) ve kamera/mikrofon destekli tarayıcı gerekir.');
 let stream;
 try{stream=await navigator.mediaDevices.getUserMedia({audio:true,video:kind==='video'})}catch(error){console.error('Medya izni alınamadı',error);return toast('Arama için mikrofon ve kamera izni vermen gerekir.')}
 const conversationRef=doc(db,'conversations',safeId(me.uid,chatPeer.uid)),members=[me.uid,chatPeer.uid].sort();
 if(!(await getDoc(conversationRef)).exists())await setDoc(conversationRef,{members,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:''});
 const ref=doc(collection(conversationRef,'calls'));
 try{
  activeCallId=ref.id;activeCallRole='caller';callStream=stream;
  await setDoc(ref,{callerId:me.uid,calleeId:chatPeer.uid,kind,status:'preparing',offer:{type:'offer',sdp:''},createdAt:serverTimestamp()});
  bindPeerConnection(kind,ref,'caller',stream);
  setCallUi({status:'Aranıyor…',panel:true,kind});
  const offer=await callPc.createOffer();await callPc.setLocalDescription(offer);
  setCallUi({status:'Karşı tarafın yanıtı bekleniyor…',panel:true,kind});
  callTimeout=setTimeout(()=>{if(activeCallId===ref.id){toast('Yanıt gelmedi; arama kapatıldı.');endCall()}},45000);
  await updateDoc(ref,{offer:{type:callPc.localDescription.type,sdp:callPc.localDescription.sdp},status:'ringing'});
 }catch(error){console.error('Arama başlatılamadı',error);if(activeCallId)await updateDoc(ref,{status:'ended',updatedAt:serverTimestamp(),offer:deleteField(),answer:deleteField()}).catch(()=>{});cleanupCall();toast('Arama başlatılamadı. Sohbet kurallarını ve bağlantıyı kontrol et.')}
}async function acceptCall(){const ref=incomingCallRef;if(!ref||!chatPeer||chatPeer.bot)return;try{const snap=await getDoc(ref);if(!snap.exists()||snap.data().status!=='ringing')return cleanupCall();const data=snap.data(),stream=await navigator.mediaDevices.getUserMedia({audio:true,video:data.kind==='video'});bindPeerConnection(data.kind,ref,'callee',stream);await callPc.setRemoteDescription(new RTCSessionDescription(data.offer));await flushRemoteCandidates();const answer=await callPc.createAnswer();await callPc.setLocalDescription(answer);await updateDoc(ref,{answer:{type:callPc.localDescription.type,sdp:callPc.localDescription.sdp},status:'active'});setCallUi({status:'Bağlandı',panel:true,connected:true,kind:data.kind})}catch(error){console.error('Arama yanıtlanamadı',error);toast('Arama açılamadı. Mikrofon/kamera iznini ve bağlantıyı kontrol et.');await endCall()}}
async function endCall(){const ref=currentCallRef();if(ref)try{await updateDoc(ref,{status:'ended',updatedAt:serverTimestamp(),offer:deleteField(),answer:deleteField()})}catch(error){console.warn('Arama kapatılamadı',error)}cleanupCall()}
function watchIncomingCalls(){
 if(unsubCalls){unsubCalls();unsubCalls=null}
 if(!chatPeer||chatPeer.bot||!me)return;
 const calls=collection(db,'conversations',safeId(me.uid,chatPeer.uid),'calls');
 unsubCalls=onSnapshot(query(calls,orderBy('createdAt','desc'),limit(1)),snap=>{
  if(activeCallId||!snap.size)return;
  const call=snap.docs[0],data=call.data();
  if(data.status==='ended'){if(activeCallId===call.id)cleanupCall();return}
  if(data.status!=='ringing'||data.calleeId!==me.uid)return;
  if(data.createdAt?.toMillis?.()&&Date.now()-data.createdAt.toMillis()>60000){updateDoc(call.ref,{status:'ended',updatedAt:serverTimestamp(),offer:deleteField(),answer:deleteField()}).catch(()=>{});return}
  incomingCallRef=call.ref;activeCallId=call.id;activeCallRole='callee';
  setCallUi({status:`${data.kind==='video'?'Görüntülü':'Sesli'} arama geliyor`,panel:true,incoming:true,kind:data.kind});
 },error=>{console.warn('Gelen arama dinlenemedi',error)})
}async function safetyAction(uid,kind){if(!needLogin()||!uid)return;try{if(kind==='block'){await setDoc(doc(db,'blocks',`${me.uid}_${uid}`),{blockerId:me.uid,blockedId:uid,createdAt:serverTimestamp()});toast('Hesap engellendi.')}else{await addDoc(collection(db,'reports'),{reporterId:me.uid,targetId:uid,targetType:'user',reason:'uygunsuz_icerik',createdAt:serverTimestamp()});toast('Bildirimin alındı. Teşekkürler.')}}catch{toast('Bu işlem için güvenlik kurallarının güncellenmesi gerekiyor.')}}
document.addEventListener('click',async e=>{
 const callButton=e.target.closest('[data-start-call]');if(callButton){await startCall(callButton.dataset.startCall);return}
 if(e.target.closest('#accept-call')){await acceptCall();return}
 if(e.target.closest('#decline-call')||e.target.closest('#end-call')){await endCall();return}
 if(e.target.closest('#mute-call')){const track=callStream?.getAudioTracks()[0];if(track){track.enabled=!track.enabled;$('#mute-call').textContent=track.enabled?'Mikrofonu kapat':'Mikrofonu aç'}return}
 if(e.target.closest('#camera-call')){const track=callStream?.getVideoTracks()[0];if(track){track.enabled=!track.enabled;$('#camera-call').textContent=track.enabled?'Kamerayı kapat':'Kamerayı aç'}return}
 const storyCreate=e.target.closest('[data-create-story]');if(storyCreate){e.stopImmediatePropagation();if(needLogin())$('#story-create-modal').classList.add('open');return}
 const storyView=e.target.closest('[data-view-story]');if(storyView){e.stopImmediatePropagation();const s=stories.find(x=>x.id===storyView.dataset.viewStory);if(s)renderStoryViewer(s);return}
 const sw=e.target.closest('[data-story-color]');if(sw){colorIndex=+sw.dataset.storyColor;document.querySelectorAll('[data-story-color]').forEach(x=>x.classList.toggle('selected',x===sw));return}
 if(e.target.closest('#publish-story')){if(!needLogin())return;const text=$('#story-input').value.trim();if(!text)return toast('Hikâyene kısa bir not yaz.');try{await addDoc(collection(db,'stories'),{authorId:me.uid,authorName:name(me),text,palette:colorIndex,createdAt:serverTimestamp(),expiresAt:Timestamp.fromMillis(Date.now()+86400000)});$('#story-input').value='';$('#story-create-modal').classList.remove('open');await loadStories();toast('Hikâyen 24 saat boyunca görünür.')}catch{toast('Hikâye paylaşmak için Firestore kurallarının yayımlanması gerekiyor.')}return}
 const follow=e.target.closest('[data-follow]');if(follow){e.stopImmediatePropagation();await toggleFollow(follow.dataset.follow);return}
 const sr=e.target.closest('[data-start-chat]');if(sr){const row=sr.closest('[data-user]');await openChat(row.dataset.user);return}
 if(e.target.closest('[data-open-bot]')){openBotChat();return}
 if(e.target.closest('#new-message')){if(!people.length)await loadPeople();$('#discover-people').innerHTML=people.map(u=>personRow(u,true)).join('')||`<p class="empty">${tr('no_people')}</p>`;go('search');return}
 if(e.target.closest('#new-group')){if(!people.length)await loadPeople();await renderGroupCandidates();$('#create-group-modal').classList.add('open');return}
 if(e.target.closest('#create-group')){await createGroup();return}
 const acceptInvite=e.target.closest('[data-accept-group-invite]');if(acceptInvite){await respondToGroupInvite(acceptInvite.dataset.acceptGroupInvite,true);return}
 const declineInvite=e.target.closest('[data-decline-group-invite]');if(declineInvite){await respondToGroupInvite(declineInvite.dataset.declineGroupInvite,false);return}
 const groupButton=e.target.closest('[data-open-group]');if(groupButton){openGroupChat(groupButton.dataset.groupId);return}
 if(e.target.closest('[data-open-chat]')){await openChat(e.target.closest('[data-user]').dataset.user);return}
 if(e.target.closest('#send-message')){await sendMessage();return}
 if(e.target.closest('#back-to-conversations')){if(activeCallId){toast(tr('finish_call_first'));return}$('#chat-view').style.display='none';$('#messages-layout').classList.remove('chat-open');$('#chat-empty').hidden=false;if(unsubChat){unsubChat();unsubChat=null}if(unsubCalls){unsubCalls();unsubCalls=null}return}
 const action=e.target.closest('[data-safety]');if(action){await safetyAction(action.dataset.safety,action.dataset.kind);return}
});
$('#search-input')?.addEventListener('input',e=>loadPeople(e.target.value));$('#message-input')?.addEventListener('keydown',e=>{if(e.key==='Enter')sendMessage()});
initStoryModal();
onAuthStateChanged(auth,async user=>{if(!user&&activeCallId)await endCall();stopConversationStreams();conversationRenderVersion++;if(unsubChat){unsubChat();unsubChat=null}if(unsubCalls){unsubCalls();unsubCalls=null}if(!user){$('#chat-view').style.display='none';$('#messages-layout').classList.remove('chat-open');$('#chat-empty').hidden=false}me=user;if(user){const handle=(user.displayName||'pera').toLocaleLowerCase('tr').replace(/[^a-z0-9._]/g,'').slice(0,24)||'pera';try{await setDoc(doc(db,'users',user.uid),{displayName:user.displayName||'Pera kullanıcısı',handle,updatedAt:serverTimestamp()},{merge:true})}catch{}await loadPeople($('#search-input')?.value||'');await loadStories();await loadConversations();await renderActivity();await renderProfile()}else{people=[];directConversations=[];groupConversations=[];groupInvitations=[];chatPeer=null;renderStories();$('#discover-people').innerHTML='';$('#conversations').innerHTML=`<p class="empty">${tr('login_needed')}</p>`;$('#group-invitations').innerHTML='';renderActivity()}});





