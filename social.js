import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, onAuthStateChanged, signOut, updateProfile, deleteUser, reauthenticateWithCredential, EmailAuthProvider } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore, collection, doc, setDoc, getDoc, getDocs, getCountFromServer, query, where, orderBy, limit, onSnapshot, addDoc, deleteDoc, updateDoc, deleteField, arrayUnion, arrayRemove, serverTimestamp, Timestamp, writeBatch } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { getStorage, ref as storageRef, uploadBytes, getBlob, deleteObject } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-storage.js';

const cfg={apiKey:'AIzaSyC43u_aulch4eJ4rNLtR1MhYfWrqxtbPIo',authDomain:'pera-web-f5b2b.firebaseapp.com',databaseURL:'https://pera-web-f5b2b-default-rtdb.firebaseio.com',projectId:'pera-web-f5b2b',storageBucket:'pera-web-f5b2b.firebasestorage.app',messagingSenderId:'435357846561',appId:'1:435357846561:web:6b6cbbe6e86967625aa760',measurementId:'G-X3RFZR29T0'};
const app=getApps()[0]||initializeApp(cfg), auth=getAuth(app), db=getFirestore(app), storage=getStorage(app);
let me=null, people=[], stories=[], chatPeer=null, unsubChat=null, unsubConversations=[], colorIndex=0;
let directConversations=[], groupConversations=[], groupInvitations=[], conversationRenderVersion=0, chatRenderVersion=0, communityChannelsRenderVersion=0;
let channels=[], publicChannels=[], ownedChannels=[], memberChannels=[], unsubChannels=[], activeChannel=null, activeChannelInviteToken='', unsubChannelPosts=null, editingChannel=null, channelSlugEdited=false, channelManageRequestId=0;
const settingsKey='pera-settings-v1',hiddenChatsKey='pera-hidden-chats-v1',unfollowedUsersKey='pera-unfollowed-users-v1';
let hiddenChats=readHiddenChats(),unfollowedUsers=readUnfollowedUsers();
let recorder=null, recordingStream=null, audioParts=[], recordingTimer=null, mediaObjectUrls=[];
let unsubCalls=null, unsubActiveCall=null, unsubRemoteCandidates=null, callPc=null, callStream=null, activeCallId=null, activeCallRole=null, pendingRemoteCandidates=[], callTimeout=null;
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const name=u=>u?.displayName||u?.handle||'Pera';
const colors=['#f1b18a','#788bc5','#67917d','#c27f9a','#c69754'];
const toast=m=>window.toast?window.toast(m):alert(m);
const followsRef=collection(db,'follows'), blocksRef=collection(db,'blocks');
const safeId=(a,b)=>[a,b].sort().join('_');
function readHiddenChats(){try{return JSON.parse(localStorage.getItem(hiddenChatsKey)||'{}')}catch{return {}}}
function readUnfollowedUsers(){try{return JSON.parse(localStorage.getItem(unfollowedUsersKey)||'{}')}catch{return {}}}
function rememberUnfollowedUser(uid,user){if(!me||!user)return;unfollowedUsers[`${me.uid}:${uid}`]={uid,displayName:user.displayName||user.handle||tr('user'),handle:user.handle||'',photoData:user.photoData||''};try{localStorage.setItem(unfollowedUsersKey,JSON.stringify(unfollowedUsers))}catch(error){console.warn('Takip listesi kaydedilemedi',error)}}
function forgetUnfollowedUser(uid){if(!me)return;delete unfollowedUsers[`${me.uid}:${uid}`];try{localStorage.setItem(unfollowedUsersKey,JSON.stringify(unfollowedUsers))}catch(error){console.warn('Takip listesi kaydedilemedi',error)}}
function hiddenChatKey(type,id){return `${me?.uid||'guest'}:${type}:${id}`}
function chatHiddenAt(type,id){return Number(hiddenChats[hiddenChatKey(type,id)])||0}
function isChatHidden(type,id,updatedAt){const cutoff=chatHiddenAt(type,id);return cutoff>0&&(updatedAt?.toMillis?.()||0)<=cutoff}
function needLogin(){if(!me&&auth.currentUser)me=auth.currentUser;if(!me){document.querySelector('#auth-button')?.click();toast(tr('login_needed_action'));return false}return true}
function locale(){return ({tr:'tr-TR',en:'en-US',ar:'ar'})[window.PeraI18n?.language]||'tr-TR'}
function timeVal(t){return t?.toDate?.()?.toLocaleString(locale(),{hour:'2-digit',minute:'2-digit'})||''}
function conversationTime(t){const date=t?.toDate?.();if(!date)return '';const now=new Date();if(date.toDateString()===now.toDateString())return date.toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit'});const yesterday=new Date(now);yesterday.setDate(now.getDate()-1);if(date.toDateString()===yesterday.toDateString())return tr('yesterday');return date.toLocaleDateString(locale(),{day:'numeric',month:'short'})}
async function loadPeople(search=''){
 if(!me)return;
 const uid=me.uid;
 try{const snap=await getDocs(query(collection(db,'users'),limit(100)));if(me?.uid!==uid)return;people=snap.docs.map(d=>({uid:d.id,...d.data()})).filter(u=>u.uid!==uid&&!u.disabled&&u.displayName!=='Deleted account');
 const q=search.trim().toLocaleLowerCase(window.PeraI18n?.language||'tr');const filtered=people.filter(u=>`${u.handle||''} ${u.displayName||''}`.toLocaleLowerCase(window.PeraI18n?.language||'tr').includes(q));
 $('#discover-people').innerHTML=filtered.slice(0,30).map(personRow).join('')||`<p class="empty">${tr('people_not_found')}</p>`;renderSuggestions();
 }catch(e){$('#discover-people').innerHTML=`<p class="empty">${tr('people_load_error')}</p>`}
}
function personRow(u,conversation=false){return `<div class="person-row" data-user="${esc(u.uid)}"><div class="avatar">${isInlinePhoto(u.photoData)?`<img src="${esc(u.photoData)}" alt="">`:esc((u.displayName||u.handle||'P')[0].toLocaleUpperCase(window.PeraI18n?.language||'tr'))}</div><div class="person-meta"><div class="author">${esc(u.displayName||u.handle||tr('user'))}</div><div class="subtle">@${esc(u.handle||'pera')}</div></div>${conversation?`<button class="primary" data-start-chat>${tr('message_action')}</button>`:`<button class="follow" data-follow="${esc(u.uid)}">${tr('follow')}</button>`}</div>`}
async function refreshFollowButtons(){if(!me)return;const ids=people.map(x=>x.uid);await Promise.all(ids.map(async uid=>{const b=document.querySelector(`[data-follow="${CSS.escape(uid)}"]`);if(!b)return;try{b.textContent=(await getDoc(doc(db,'follows',`${me.uid}_${uid}`))).exists()?tr('following'):tr('follow')}catch{}}))}
function renderSuggestions(){const target=$('#suggestions');if(!target)return;target.innerHTML=people.slice(0,4).map(u=>personRow(u)).join('');refreshFollowButtons()}
async function renderStories(){const root=$('#stories');if(!root)return;const active=stories.filter(s=>s.expiresAt?.toMillis?.()>Date.now());const mine=active.filter(s=>s.authorId===me?.uid);root.innerHTML=`<button class="story" data-create-story><div class="story-ring"><div class="avatar" style="background:#eee">${mine.length?'✦':'<span class="addmark">+</span>'}</div></div>Hikâyen</button>`+active.filter(s=>s.authorId!==me?.uid).map(s=>`<button class="story" data-view-story="${esc(s.id)}"><div class="story-ring"><div class="avatar" style="background:${colors[(s.palette||0)%colors.length]}">${esc((s.authorName||'P')[0])}</div></div>${esc(s.authorName)}</button>`).join('');}
function renderStoryViewer(s){$('#story-title').textContent=s.authorName||'Hikâye';const art=$('#story-art');art.style.background=`linear-gradient(145deg,${colors[(s.palette||0)%colors.length]},#6c587e)`;art.querySelector('.symbol').textContent=s.text||'';art.querySelector('.symbol').style.fontSize='22px';art.querySelector('.symbol').style.padding='24px';art.querySelector('.symbol').style.textAlign='center';$('#story-modal').classList.add('open')}
function initStoryModal(){const row=$('#story-swatches');if(!row)return;row.innerHTML=colors.map((c,i)=>`<button class="swatch ${i===0?'selected':''}" style="background:${c}" data-story-color="${i}" aria-label="Renk ${i+1}"></button>`).join('')}
async function loadStories(){if(!me)return;try{const snap=await getDocs(query(collection(db,'stories'),orderBy('expiresAt','desc'),limit(100)));stories=snap.docs.map(d=>({id:d.id,...d.data()}));renderStories()}catch{}}
const pendingFollowIds=new Set();
async function toggleFollow(uid){
 if(!needLogin()||uid===me.uid||pendingFollowIds.has(uid))return;
 pendingFollowIds.add(uid);
 const followerId=me.uid,ref=doc(db,'follows',`${followerId}_${uid}`);
 let phase='read';
 try{
  const current=await getDoc(ref);
  if(current.exists()){
   phase='lookup';
   const user=people.find(person=>person.uid===uid)||await getDoc(doc(db,'users',uid)).then(result=>result.exists()?{uid,...result.data()}:null).catch(error=>{console.warn('Takipten çıkarken profil bilgisi alınamadı',error);return null});
   if(user)rememberUnfollowedUser(uid,user);
   phase='delete';
   await deleteDoc(ref);
  }else{
   phase='create';
   await setDoc(ref,{followerId,followingId:uid,createdAt:serverTimestamp()});
   forgetUnfollowedUser(uid);
  }
 }catch(error){
  const code=typeof error?.code==='string'?error.code:'unknown';
  const language=window.PeraI18n?.language||'tr';
  const stages={tr:{read:'okuma',lookup:'profil bulma',create:'takip ekleme',delete:'takipten çıkma'},en:{read:'read',lookup:'profile lookup',create:'follow creation',delete:'unfollow'},ar:{read:'القراءة',lookup:'البحث عن الملف الشخصي',create:'إضافة متابعة',delete:'إلغاء المتابعة'}};
  console.error(`Takip işlemi başarısız: ${phase}`,error);
  toast(tr('follow_error').replace('{phase}',stages[language]?.[phase]||phase).replace('{code}',code));
  return;
 }finally{
  pendingFollowIds.delete(uid);
 }
 try{
  await loadPeople($('#search-input')?.value||'');
  await renderProfile();
 }catch(error){
  console.warn('Takip kaydı güncellendi, ekran yenilenemedi',error);
 }
}
const settingRows=[['account','👤','settings_account','settings_account_desc','#238fd1'],['chat','☷','settings_chat','settings_chat_desc','#e3a52b'],['privacy','◆','settings_privacy','settings_privacy_desc','#38b94f'],['notifications','◖','settings_notifications','settings_notifications_desc','#e34d68'],['storage','◧','settings_storage','settings_storage_desc','#347bd8'],['folders','▰','settings_folders','settings_folders_desc','#1689c9'],['devices','▣','settings_devices','settings_devices_desc','#29a8b4'],['power','▱','settings_power','settings_power_desc','#dd762b'],['language','文','settings_language','settings_language_desc','#9559d7']];
async function openFollowingList(){
 if(!needLogin())return;
 const root=$('#settings-modal-content'),modal=$('#settings-modal');
 if(!root||!modal)return;
 $('#settings-modal-title').textContent=tr('following_list');
 root.innerHTML=`<p class="settings-help">${tr('following_list_loading')}</p>`;
 modal.classList.add('open');
 try{
  const snap=await getDocs(query(followsRef,where('followerId','==',me.uid)));
  const followingIds=new Set(snap.docs.map(item=>item.data().followingId));
  const followed=await Promise.all(snap.docs.map(async item=>{
   const uid=item.data().followingId;
   return people.find(person=>person.uid===uid)||await getDoc(doc(db,'users',uid)).then(result=>result.exists()?{uid,...result.data()}:null);
  }));
  const unfollowed=Object.entries(unfollowedUsers).filter(([key,user])=>key.startsWith(`${me.uid}:`)&&!followingIds.has(user.uid)).map(([,user])=>user);
  const users=[...followed.filter(Boolean),...unfollowed.filter(user=>user.displayName!=='Deleted account')];
  const rows=users.map(user=>{
   const uid=user.uid,label=user.displayName||user.handle||tr('user'),isFollowing=followingIds.has(uid);
   return `<div class="person-row" data-user="${esc(uid)}">${avatarMarkup(user.photoData,(label[0]||'P').toLocaleUpperCase(window.PeraI18n?.language||'tr'))}<div class="person-meta"><div class="author">${esc(label)}</div><div class="subtle">@${esc(user.handle||uid.slice(0,8))}</div></div>${isFollowing?`<button class="quiet" type="button" data-unfollow-following="${esc(uid)}">${esc(tr('unfollow'))}</button>`:`<button class="follow" type="button" data-follow-unfollowed="${esc(uid)}">${esc(tr('follow'))}</button>`}</div>`;
  });
  root.innerHTML=rows.join('')||`<p class="empty">${tr('following_list_empty')}</p>`;
 }catch(error){console.warn('Takip listesi yüklenemedi',error);root.innerHTML=`<p class="empty">${tr('following_list_load_error')}</p>`}
}
document.addEventListener('click',async event=>{
 const open=event.target.closest('[data-open-following]');
 if(open){await openFollowingList();return}
 const unfollow=event.target.closest('[data-unfollow-following]');
 if(unfollow){
  if(!needLogin())return;
  try{
   const uid=unfollow.dataset.unfollowFollowing,user=people.find(person=>person.uid===uid)||await getDoc(doc(db,'users',uid)).then(result=>result.exists()?{uid,...result.data()}:null);
   if(user)rememberUnfollowedUser(uid,user);
   await deleteDoc(doc(db,'follows',`${me.uid}_${uid}`));
   await loadPeople($('#search-input')?.value||'');await renderProfile();await openFollowingList();
  }catch(error){console.warn('Takipten çıkılamadı',error);toast(tr('follow_error'))}
  return;
 }
 const refollow=event.target.closest('[data-follow-unfollowed]');
 if(refollow){
  if(!needLogin())return;
  const uid=refollow.dataset.followUnfollowed;
  try{await setDoc(doc(db,'follows',`${me.uid}_${uid}`),{followerId:me.uid,followingId:uid,createdAt:serverTimestamp()});forgetUnfollowedUser(uid);await loadPeople($('#search-input')?.value||'');await renderProfile();await openFollowingList()}
  catch(error){console.warn('Takip edilemedi',error);toast(tr('follow_error'))}
 }
});
function renderSettingsMenu(){return `<section class="account-settings-menu">${settingRows.map(([id,icon,title,description,color])=>`<button class="settings-row" type="button" data-settings-category="${id}"><span class="settings-icon" style="background:${color}">${icon}</span><span class="settings-copy"><strong>${esc(tr(title))}</strong><small>${esc(tr(description))}</small></span><span class="contact-chevron">›</span></button>`).join('')}<button class="settings-row" type="button" data-open-following><span class="settings-icon" style="background:#288fd1">👥</span><span class="settings-copy"><strong>${esc(tr('following_list'))}</strong><small>${esc(tr('following_list_desc'))}</small></span><span class="contact-chevron">›</span></button></section>`}
function readAppSettings(){try{return {wallpaper:'default',theme:localStorage.getItem('pera-theme')||'light',animations:true,lastSeen:'everyone',profileVisibility:'everyone',notificationSound:true,notificationBadge:true,autoDownloadMedia:true,reduceDataUsage:false,powerSaving:false,folders:[],...JSON.parse(localStorage.getItem(settingsKey)||'{}')}}catch{return {wallpaper:'default',theme:'light',animations:true,lastSeen:'everyone',profileVisibility:'everyone',notificationSound:true,notificationBadge:true,autoDownloadMedia:true,reduceDataUsage:false,powerSaving:false,folders:[]}}}
function persistAppSettings(settings){localStorage.setItem(settingsKey,JSON.stringify(settings));applyAppSettings(settings)}
function applyAppSettings(settings=readAppSettings()){document.body.dataset.wallpaper=settings.wallpaper||'default';document.body.classList.toggle('reduce-motion',!settings.animations||settings.powerSaving);const dark=settings.theme==='dark';document.body.classList.toggle('theme-dark',dark);localStorage.setItem('pera-theme',dark?'dark':'light');document.querySelectorAll('[data-theme-toggle]').forEach(button=>{button.textContent=dark?'☀':'◐';button.setAttribute('aria-label',tr(dark?'use_light_theme':'use_dark_theme'));button.title=tr(dark?'use_light_theme':'use_dark_theme')})}
function openSettingsCategory(category){if(!needLogin())return;const root=$('#settings-modal-content'),settings=readAppSettings();if(!root)return;let content='';if(category==='account'){content=`<div class="settings-form"><label>${tr('display_name')}<input id="account-display-name" type="text" maxlength="32" value="${esc(name(me))}"></label><label>${tr('username')}<input id="account-username" type="text" maxlength="24" value="${esc(me.handle||'')}"></label><label>${tr('about')}<textarea id="account-about" maxlength="160">${esc(me.about||'')}</textarea></label><div class="photo-picker"><label>${tr('profile_photo')}<input id="account-photo-input" type="file" accept="image/*"></label><img id="account-photo-preview" class="photo-preview" alt="${tr('profile_photo')}" hidden><button type="button" class="quiet" id="remove-account-photo" ${isInlinePhoto(me.photoData)?'':'hidden'}>${tr('remove_photo')}</button><small class="settings-help">${tr('photo_size_help')}</small></div><label>${tr('email')}<input type="email" value="${esc(me.email||'') }" readonly></label><p class="settings-help">${tr('password_management_note')}</p><button class="primary" id="save-account">${tr('save_changes')}</button><section class="account-delete-section"><h3>${tr('delete_account')}</h3><p class="settings-help">${tr('delete_account_warning')}</p><label>${tr('delete_account_password')}<input id="delete-account-password" type="password" autocomplete="current-password"></label><button class="primary" type="button" data-delete-account style="background:#b4233a;color:#fff">${tr('delete_account')}</button></section></div>`}else if(category==='chat'){content=`<div class="settings-form"><label>${tr('wallpaper')}<select data-setting-key="wallpaper"><option value="default">${tr('wallpaper_default')}</option><option value="soft">${tr('wallpaper_soft')}</option><option value="blue">${tr('wallpaper_blue')}</option></select></label><label>${tr('theme')}<select data-setting-key="theme"><option value="light">${tr('theme_light')}</option><option value="dark">${tr('theme_dark')}</option></select></label><label class="settings-choice"><input type="checkbox" data-setting-key="animations">${tr('animations')}</label><button class="primary" data-save-settings="chat">${tr('save_changes')}</button></div>`}else if(category==='privacy'){content=`<div class="settings-form"><label>${tr('last_seen')}<select data-setting-key="lastSeen"><option value="everyone">${tr('last_seen_everyone')}</option><option value="contacts">${tr('last_seen_contacts')}</option><option value="nobody">${tr('last_seen_nobody')}</option></select></label><label>${tr('profile_visibility')}<select data-setting-key="profileVisibility"><option value="everyone">${tr('last_seen_everyone')}</option><option value="contacts">${tr('last_seen_contacts')}</option><option value="nobody">${tr('last_seen_nobody')}</option></select></label><p class="settings-help">${tr('privacy_settings_local_note')}</p><button class="primary" data-save-settings="privacy">${tr('save_changes')}</button></div>`}else if(category==='notifications'){content=`<div class="settings-form"><label class="settings-choice"><input type="checkbox" data-setting-key="notificationSound">${tr('notifications_sound')}</label><label class="settings-choice"><input type="checkbox" data-setting-key="notificationBadge">${tr('notifications_badge')}</label><p class="settings-help">${tr('notifications_settings_local_note')}</p><button class="primary" data-save-settings="notifications">${tr('save_changes')}</button></div>`}else if(category==='storage'){content=`<div class="settings-form"><label class="settings-choice"><input type="checkbox" data-setting-key="autoDownloadMedia">${tr('auto_download_media')}</label><label class="settings-choice"><input type="checkbox" data-setting-key="reduceDataUsage">${tr('reduce_data_usage')}</label><p class="settings-help">${tr('media_limits_note')}</p><button class="primary" data-save-settings="storage">${tr('save_changes')}</button></div>`}else if(category==='folders'){content=`<div class="settings-form"><label>${tr('folder_name')}<input id="folder-name-input" type="text" maxlength="24" placeholder="${esc(tr('folder_placeholder'))}"></label><div class="settings-folder-list">${settings.folders.map((folder,index)=>`<span class="settings-folder-chip">${esc(folder)}<button type="button" data-remove-folder="${index}" aria-label="${tr('remove')}">×</button></span>`).join('')||`<p class="settings-help">${tr('no_folders')}</p>`}</div><button class="primary" id="add-folder">${tr('add_folder')}</button></div>`}else if(category==='devices'){content=`<div class="settings-form"><div class="settings-current-device"><strong>${tr('current_device')}</strong><p>${tr('device_description')}</p><small>${esc((navigator.userAgent||'Web browser').slice(0,180))}</small></div><p class="settings-help">${tr('device_signout_note')}</p><button class="primary" id="sign-out-device">${tr('sign_out_this_device')}</button></div>`}else if(category==='power'){content=`<div class="settings-form"><label class="settings-choice"><input type="checkbox" data-setting-key="powerSaving">${tr('power_saver')}</label><p class="settings-help">${tr('settings_power_desc')}</p><button class="primary" data-save-settings="power">${tr('save_changes')}</button></div>`}else if(category==='language'){content=`<div class="settings-form"><label>${tr('settings_language')}<select data-setting-key="language"><option value="tr">Türkçe</option><option value="ar">العربية</option><option value="en">English</option></select></label><button class="primary" data-save-settings="language">${tr('save_changes')}</button></div>`}$('#settings-modal-title').textContent=tr(`settings_${category}`);root.innerHTML=content;if(category==='account')setPhotoPreview('#account-photo-preview',me.photoData);root.querySelectorAll('[data-setting-key]').forEach(control=>{const key=control.dataset.settingKey,value=key==='language'?window.PeraI18n?.language:settings[key];if(control.type==='checkbox')control.checked=Boolean(value);else if(value!=null)control.value=value});$('#settings-modal').classList.add('open')}
async function saveAccountSettings(){if(!needLogin())return;const displayName=$('#account-display-name').value.trim(),handle=$('#account-username').value.trim().toLowerCase(),about=$('#account-about').value.trim(),photoInput=$('#account-photo-input'),photoChange=photoInput?.dataset.photoData;if(!displayName||displayName.length>32)return toast(tr('account_update_error'));if(!/^[a-z0-9._]{3,24}$/.test(handle))return toast(tr('username_invalid'));try{if(handle!==(me.handle||'').toLowerCase()){const matches=await getDocs(query(collection(db,'users'),where('handle','==',handle),limit(2)));if(matches.docs.some(item=>item.id!==me.uid))return toast(tr('username_taken'))}await updateProfile(auth.currentUser,{displayName});const update={displayName,handle,about,updatedAt:serverTimestamp(),...(photoChange!==undefined?{photoData:photoChange}:{})};await setDoc(doc(db,'users',me.uid),update,{merge:true});me={...me,displayName,handle,about,...(photoChange!==undefined?{photoData:photoChange}:{})};$('#settings-modal').classList.remove('open');await renderProfile();toast(tr('account_updated'))}catch(error){console.warn('Hesap bilgisi güncellenemedi',error);toast(tr('account_update_error'))}}
async function deleteAccount(){
 if(!needLogin())return;
 const user=auth.currentUser,password=$('#delete-account-password')?.value||'';
 if(!user?.email||!user.providerData.some(provider=>provider.providerId==='password'))return toast(tr('delete_account_password_unsupported'));
 if(!password)return toast(tr('delete_account_password_required'));
 if(!window.confirm(tr('delete_account_confirm')))return;
 const runDeleteStep=async(label,operation)=>{try{return await operation()}catch(error){if(error&&typeof error==='object')error.peraDeleteStage=label;throw error}};
 const removeRefs=async(label,refs)=>{for(let index=0;index<refs.length;index+=400){const batch=writeBatch(db);refs.slice(index,index+400).forEach(ref=>batch.delete(ref));await runDeleteStep(label,()=>batch.commit())}};
 try{
  await runDeleteStep('Şifre doğrulama',()=>reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,password)));
  const uid=user.uid;
  const [posts,stories,following,blocks,ownedChannels]=await Promise.all([
   runDeleteStep('Gönderi kayıtlarını okuma',()=>getDocs(query(collection(db,'posts'),where('authorId','==',uid)))),
   runDeleteStep('Hikâye kayıtlarını okuma',()=>getDocs(query(collection(db,'stories'),where('authorId','==',uid)))),
   runDeleteStep('Takip kayıtlarını okuma',()=>getDocs(query(followsRef,where('followerId','==',uid)))),
   runDeleteStep('Engelleme kayıtlarını okuma',()=>getDocs(query(blocksRef,where('blockerId','==',uid)))),
   runDeleteStep('Sahip olunan kanalları okuma',()=>getDocs(query(collection(db,'channels'),where('ownerId','==',uid))))
  ]);
  const channelChildren=await Promise.all(ownedChannels.docs.map(async channel=>{
   const [channelPosts,actions]=await Promise.all([
    runDeleteStep('Kanal gönderilerini okuma',()=>getDocs(collection(db,'channels',channel.id,'posts'))),
    runDeleteStep('Kanal işlem kayıtlarını okuma',()=>getDocs(collection(db,'channels',channel.id,'actions')))
   ]);
   return {channel,postRefs:channelPosts.docs.map(item=>item.ref),actionRefs:actions.docs.map(item=>item.ref)};
  }));
  const cleanup=[
   ['Kullanıcının gönderilerini silme',posts.docs.map(item=>item.ref)],
   ['Kullanıcının hikâyelerini silme',stories.docs.map(item=>item.ref)],
   ['Takip kayıtlarını silme',following.docs.map(item=>item.ref)],
   ['Engelleme kayıtlarını silme',blocks.docs.map(item=>item.ref)],
   ['Kanal gönderilerini silme',channelChildren.flatMap(item=>item.postRefs)],
   ['Kanal işlem kayıtlarını silme',channelChildren.flatMap(item=>item.actionRefs)],
   ['Kanal davetlerini silme',channelChildren.filter(item=>item.channel.data().inviteToken).map(item=>doc(db,'channelInvites',item.channel.data().inviteToken))],
   ['Kanalları silme',ownedChannels.docs.map(item=>item.ref)]
  ];
  for(const [label,refs] of cleanup)await removeRefs(label,refs);
  const profileRef=doc(db,'users',uid),profile=await runDeleteStep('Profil kaydını okuma',()=>getDoc(profileRef));
  if(profile.exists()){
   try{await runDeleteStep('Profil kaydını silme',()=>deleteDoc(profileRef))}
   catch(error){
    if(error?.code!=='permission-denied')throw error;
    await runDeleteStep('Profili anonimleştirme',()=>setDoc(profileRef,{displayName:'Deleted account',handle:'',about:'',photoData:'',updatedAt:serverTimestamp()}));
   }
  }
  for(const key of Object.keys(hiddenChats))if(key.startsWith(uid+':'))delete hiddenChats[key];
  for(const key of Object.keys(unfollowedUsers))if(key.startsWith(uid+':'))delete unfollowedUsers[key];
  try{localStorage.setItem(hiddenChatsKey,JSON.stringify(hiddenChats));localStorage.setItem(unfollowedUsersKey,JSON.stringify(unfollowedUsers))}catch(error){console.warn('Yerel hesap verileri temizlenemedi',error)}
  await runDeleteStep('Firebase hesabını silme',()=>deleteUser(user));
  $('#settings-modal').classList.remove('open');
  toast(tr('account_deleted'));
 }catch(error){console.warn('Hesap silinemedi',error);toast(tr('delete_account_error')+' ('+(error?.peraDeleteStage||'Silme adımı')+': '+(error?.code||'unknown')+')')}
}
function saveSettingsCategory(category){const settings=readAppSettings(),root=$('#settings-modal-content');root.querySelectorAll('[data-setting-key]').forEach(control=>{const key=control.dataset.settingKey,value=control.type==='checkbox'?control.checked:control.value;if(key==='language')window.PeraI18n?.setLanguage(value);else settings[key]=value});persistAppSettings(settings);$('#settings-modal').classList.remove('open');toast(tr('settings_saved'))}
async function addChatFolder(){const input=$('#folder-name-input'),value=input?.value.trim();if(!value)return;if(value.length>24)return;const settings=readAppSettings();if(settings.folders.some(folder=>folder.toLocaleLowerCase()===value.toLocaleLowerCase()))return;settings.folders.push(value);persistAppSettings(settings);openSettingsCategory('folders')}
async function saveChatFolder(){return addChatFolder()}
async function renderProfile(){
 const root=$('#profile-content');if(!root)return;
 if(!me){root.innerHTML=`<div class="telegram-profile-page"><div class="profile-topbar"><button class="profile-back" type="button" data-page="messages" aria-label="${tr('back_to_chat')}">←</button></div><div class="profile-signin"><p>${tr('sign_in_to_profile')}</p><button class="primary" data-login>${tr('sign_in')}</button></div></div>`;return}
 const uid=me.uid;let profile={};
 try{const snap=await getDoc(doc(db,'users',uid));if(me?.uid!==uid)return;profile=snap.exists()?snap.data():{}}catch(error){console.warn('Profil bilgisi yüklenemedi',error)}
 if(me?.uid!==uid)return;
 me={...me,handle:profile.handle||me.handle||'',about:profile.about||me.about||'',photoData:profile.photoData||me.photoData||''};
 const fallback=(name(me)[0]||'P').toLocaleUpperCase(window.PeraI18n?.language||'tr');
 setAvatarContent($('#rail-avatar'),me.photoData,fallback);
 const contact=me.phoneNumber||profile.phoneNumber||(me.handle?`@${me.handle}`:me.email||'');
 root.innerHTML=`<div class="telegram-profile-page">
  <div class="profile-topbar">
   <button class="profile-back" type="button" data-page="messages" aria-label="${tr('back_to_chat')}">←</button>
   <button class="profile-signout" type="button" data-profile-logout><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></svg><span>${esc(tr('logout_button'))}</span></button>
  </div>
  <section class="telegram-profile-hero">
   <div class="profile-avatar-wrap">${avatarMarkup(me.photoData,fallback)}<button class="profile-avatar-camera" type="button" data-settings-category="account" aria-label="${tr('profile_photo')}" title="${tr('profile_photo')}">📷</button></div>
   <h1>${esc(name(me))}</h1><div class="profile-contact">${esc(contact)}</div>
  </section>
  ${renderSettingsMenu()}
 </div>`;
}
window.renderPeraProfile=renderProfile;
async function renderActivity(){
 const target=$('#notices');if(!target)return;
 if(!me){target.innerHTML='<p class="empty">'+tr('login_to_notifications')+'</p>';return}
 const uid=me.uid;
 try{
  const f=await getDocs(query(followsRef,where('followingId','==',uid),limit(30)));
  if(me?.uid!==uid)return;
  const follows=await Promise.all(f.docs.map(async d=>{
   const user=await getDoc(doc(db,'users',d.data().followerId));
   if(!user.exists())return null;
   const data=user.data(),display=data.displayName||tr('user');
   return {createdAt:d.data().createdAt,html:'<div class="notification-row"><div class="avatar" style="background:#777">'+esc(display[0])+'</div><span><b>'+esc(display)+'</b> '+tr('follow_notification')+'</span></div>'};
  }));
  follows.sort((a,b)=>(b?.createdAt?.toMillis?.()||0)-(a?.createdAt?.toMillis?.()||0));
  target.innerHTML=follows.filter(Boolean).map(row=>row.html).join('')||'<p class="empty">'+tr('no_notifications')+'</p>';
 }catch{target.innerHTML='<p class="empty">'+tr('notifications_load_error')+'</p>'}
}
window.renderSocialActivity=renderActivity;
async function ensureConversation(uid){const ref=doc(db,'conversations',safeId(me.uid,uid));let existing;try{existing=await getDoc(ref)}catch{}if(existing?.exists())return ref;await setDoc(ref,{members:[me.uid,uid].sort(),createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:''});return ref}
function tr(key,vars={}){return window.PeraI18n?.t(key,vars)||key}
function isInlinePhoto(value){return typeof value==='string'&&value.length<=240000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)}
function avatarMarkup(photoData,fallback,className='avatar'){return `<div class="${className}">${isInlinePhoto(photoData)?`<img src="${esc(photoData)}" alt="">`:esc(fallback||'P')}</div>`}
function setAvatarContent(node,photoData,fallback){if(!node)return;if(isInlinePhoto(photoData))node.innerHTML=`<img src="${esc(photoData)}" alt="">`;else node.textContent=fallback||'P'}
function setPhotoPreview(id,photoData){const preview=$(id);if(!preview)return;preview.hidden=!isInlinePhoto(photoData);if(preview.hidden)preview.removeAttribute('src');else preview.src=photoData}
function showPhotoPreviewFromInput(input,previewId,removeId){const photoData=input?.dataset?.photoData||'';setPhotoPreview(previewId,photoData);const remove=$(removeId);if(remove)remove.hidden=!isInlinePhoto(photoData)}
async function compressInlinePhoto(file,compact=false){
 const maxLength=compact?96000:220000;
 const qualities=compact?[.74,.68,.60,.52,.42]:[.82,.72,.62,.52,.42,.32];
 const validType=typeof file?.type==='string'&&file.type.startsWith('image/'),validName=/\.(?:avif|bmp|gif|jpe?g|png|webp)$/i.test(file?.name||'');
 if(!file||(!validType&&!validName)||file.size>52428800)throw new Error('photo');
 let source=null,width=0,height=0,release=()=>{};
 if(typeof createImageBitmap==='function'){
  try{source=await createImageBitmap(file);width=source.width;height=source.height;release=()=>source.close?.()}catch{}
 }
 if(!source){
  const url=URL.createObjectURL(file);
  try{
   source=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('photo-decode'));image.src=url});
   width=source.naturalWidth;height=source.naturalHeight;release=()=>URL.revokeObjectURL(url)
  }catch(error){URL.revokeObjectURL(url);throw error}
 }
 try{
  if(!width||!height)throw new Error('photo-dimensions');
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d');if(!context)throw new Error('canvas');
  for(const edge of [512,384,288,224]){
   const scale=Math.min(1,edge/Math.max(width,height));canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
   context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(source,0,0,canvas.width,canvas.height);
   for(const quality of qualities){const data=canvas.toDataURL('image/jpeg',quality);if(data.startsWith('data:image/jpeg;base64,')&&data.length<=maxLength)return data}
  }
  throw new Error('photo-size')
 }finally{release()}
}

function stopConversationStreams(){unsubConversations.forEach(stop=>stop());unsubConversations=[]}
function stopChannelStreams(){unsubChannels.forEach(stop=>stop());unsubChannels=[];if(unsubChannelPosts){unsubChannelPosts();unsubChannelPosts=null}}
function renderChannels(){const root=$('#contacts-channel-list'),section=$('#contacts-channels-section');if(!root||!section)return;const rows=channels.slice().sort((a,b)=>(b.updatedAt?.toMillis?.()||0)-(a.updatedAt?.toMillis?.()||0));section.hidden=!rows.length;const language=window.PeraI18n?.language||'tr',needle=($('#channel-list-search')?.value||'').trim().toLocaleLowerCase(language),visible=rows.filter(channel=>`${channel.name||''} ${channel.description||''} ${channel.slug||''}`.toLocaleLowerCase(language).includes(needle));root.innerHTML=visible.map(channel=>`<button class="channel-row" type="button" data-open-channel="${esc(channel.id)}">${avatarMarkup(channel.photoData,channel.visibility==='public'?'◉':'🔒')}<span class="person-meta"><b>${esc(channel.name)}</b><small>${esc(channel.description||tr(channel.visibility==='public'?'channel_type_public':'channel_type_private'))}</small></span><span class="channel-kind">${esc(tr(channel.visibility==='public'?'channel_type_public':'channel_type_private'))}</span></button>`).join('')||(needle?`<p class="empty">${tr('channel_search_empty')}</p>`:'')}
function watchChannels(){stopChannelStreams();publicChannels=[];ownedChannels=[];memberChannels=[];channels=[];renderChannels();if(!me)return;const uid=me.uid;const merge=()=>{if(me?.uid!==uid)return;const merged=new Map([...publicChannels,...ownedChannels,...memberChannels].map(item=>[item.id,item]));channels=[...merged.values()];renderChannels();renderConversationList().catch(()=>{})};unsubChannels.push(onSnapshot(query(collection(db,'channels'),where('visibility','==','public'),limit(100)),snap=>{publicChannels=snap.docs.map(d=>({id:d.id,...d.data()}));merge()},error=>{console.warn('Kanallar yüklenemedi',error)}));unsubChannels.push(onSnapshot(query(collection(db,'channels'),where('ownerId','==',uid),limit(100)),snap=>{ownedChannels=snap.docs.map(d=>({id:d.id,...d.data()}));merge()},error=>{console.warn('Kanallar yüklenemedi',error)}));unsubChannels.push(onSnapshot(query(collection(db,'channels'),where('members','array-contains',uid),limit(100)),snap=>{memberChannels=snap.docs.map(d=>({id:d.id,...d.data()}));merge()},error=>{console.warn('Kanallar yüklenemedi',error)}))}
function cacheJoinedChannel(channel){if(!me||!channel||(channel.members||[]).includes(me.uid)===false)return;if(channel.ownerId===me.uid)ownedChannels=[...ownedChannels.filter(item=>item.id!==channel.id),channel];else memberChannels=[...memberChannels.filter(item=>item.id!==channel.id),channel];channels=[...new Map([...publicChannels,...ownedChannels,...memberChannels].map(item=>[item.id,item])).values()];renderChannels();renderConversationList().catch(()=>{})}
function channelUrl(channel,inviteToken=''){const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('channel',channel.id);if(inviteToken)url.searchParams.set('invite',inviteToken);return url.toString()}
function openChannelCreator(){if(!needLogin())return;const modal=$('#create-channel-modal');if(!modal)return toast(tr('channel_create_error')+' (modal-missing)');modal.classList.add('open');editingChannel=null;channelSlugEdited=false;$('#channel-settings-title').textContent=tr('channel_settings');$('#create-channel').textContent=tr('create_channel');$('#channel-name-input').value='';$('#channel-description-input').value='';$('#channel-slug-input').value='';const photo=$('#channel-photo-input');photo.value='';delete photo.dataset.photoData;setPhotoPreview('#channel-photo-preview','');$('#remove-channel-photo').hidden=true;document.querySelector('input[name="channel-type"][value="public"]').checked=true;$('#channel-type-options').hidden=false;$('#public-channel-settings').hidden=false;$('#private-channel-note').hidden=true;$('#channel-management').hidden=true;$('#channel-link-preview').textContent='';$('#channel-view-modal').classList.remove('open')}
function openChannelEditor(channel){if(!needLogin())return;if(!channel)return toast(tr('channel_not_found')+' (active-channel-missing)');if(channel.ownerId!==me?.uid)return toast(tr('channel_update_error')+' (not-channel-owner)');const modal=$('#create-channel-modal');if(!modal)return toast(tr('channel_update_error')+' (modal-missing)');editingChannel=channel;modal.classList.add('open');$('#channel-settings-title').textContent=tr('edit_channel');$('#create-channel').textContent=tr('save_channel_changes');$('#channel-name-input').value=channel.name||'';$('#channel-description-input').value=channel.description||'';const photo=$('#channel-photo-input');photo.value='';delete photo.dataset.photoData;setPhotoPreview('#channel-photo-preview',channel.photoData);$('#remove-channel-photo').hidden=!isInlinePhoto(channel.photoData);$('#channel-type-options').hidden=true;$('#public-channel-settings').hidden=true;$('#private-channel-note').hidden=true;$('#channel-management').hidden=false;showChannelManageMenu();updateChannelManagerCounts(channel);$('#channel-options-menu').hidden=true;$('#channel-view-modal').classList.remove('open')}
async function saveChannelEdits(){const channel=editingChannel;if(!channel||channel.ownerId!==me?.uid||!needLogin())return;const channelName=$('#channel-name-input').value.trim(),description=$('#channel-description-input').value.trim(),photoInput=$('#channel-photo-input'),photoChange=photoInput?.dataset.photoData;if(channelName.length<2||channelName.length>40)return toast(tr('channel_name_error'));try{const update={name:channelName,description,updatedAt:serverTimestamp(),...(photoChange!==undefined?{photoData:photoChange}:{})};await updateDoc(doc(db,'channels',channel.id),update);const updated={...channel,name:channelName,description,...(photoChange!==undefined?{photoData:photoChange}:{})};channels=channels.map(item=>item.id===updated.id?updated:item);editingChannel=null;$('#create-channel-modal').classList.remove('open');renderChannels();await openChannel(updated.id,'');toast(tr('channel_updated'))}catch(error){console.warn('Kanal ayarları kaydedilemedi',error);toast(tr('channel_update_error')+' '+(error?.code||''))}}
async function createChannel(){if(!needLogin())return;const channelName=$('#channel-name-input').value.trim(),description=$('#channel-description-input').value.trim(),photoData=$('#channel-photo-input')?.dataset.photoData||'',visibility=document.querySelector('input[name="channel-type"]:checked')?.value||'public',slug=$('#channel-slug-input').value.trim().toLowerCase();if(channelName.length<2||channelName.length>40)return toast(tr('channel_name_error'));if(visibility==='public'&&!/^[a-z0-9_]{5,32}$/.test(slug))return toast(tr('channel_link_error'));const channelRef=visibility==='public'?doc(db,'channels',slug):doc(collection(db,'channels')),inviteToken=visibility==='private'?crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-',''):'';try{const channel={name:channelName,description,ownerId:me.uid,ownerName:name(me),visibility,slug:visibility==='public'?slug:'',members:[me.uid],admins:[me.uid],bannedUsers:[],reactionMode:'all',welcomeEnabled:false,welcomeMessage:'',communityGroupId:'',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:'',...(photoData?{photoData}:{}),...(inviteToken?{inviteToken}:{})};const batch=writeBatch(db);batch.set(channelRef,channel);if(inviteToken)batch.set(doc(db,'channelInvites',inviteToken),{channelId:channelRef.id,ownerId:me.uid,active:true,createdAt:serverTimestamp()});await batch.commit();const createdAt=Timestamp.now();const createdChannel={id:channelRef.id,...channel,createdAt,updatedAt:createdAt};channels=[createdChannel,...channels.filter(item=>item.id!==channelRef.id)];renderChannels();renderConversationList().catch(()=>{});$('#create-channel-modal').classList.remove('open');if(inviteToken)await openChannel(channelRef.id,'');toast(tr('channel_created'))}catch(error){console.warn('Kanal oluşturulamadı',error);toast(`${tr('channel_create_error')} ${error?.code||''}`)}}
async function joinPrivateChannel(channelId,inviteToken){const inviteRef=doc(db,'channelInvites',inviteToken),inviteSnap=await getDoc(inviteRef);if(!inviteSnap.exists()||!inviteSnap.data().active||inviteSnap.data().channelId!==channelId)throw new Error('Invalid channel invite');await updateDoc(doc(db,'channels',channelId),{members:arrayUnion(me.uid),acceptedInviteToken:inviteToken,updatedAt:serverTimestamp()});return getDoc(doc(db,'channels',channelId))}
function filterChannelPosts(value=''){
 const needle=value.trim().toLocaleLowerCase(window.PeraI18n?.language||'tr');
 document.querySelectorAll('#channel-posts .channel-post').forEach(post=>{post.hidden=Boolean(needle)&&!post.textContent.toLocaleLowerCase(window.PeraI18n?.language||'tr').includes(needle)})
}
function updateChannelMuteButton(){
 if(!activeChannel)return;
 const muted=localStorage.getItem(`pera:channel-muted:${activeChannel.id}`)==='1',label=tr(muted?'channel_unmute':'channel_mute');
 document.querySelectorAll('[data-channel-mute-toggle]').forEach(button=>{button.setAttribute('aria-pressed',String(muted));button.setAttribute('aria-label',label);button.title=label});
 ['#channel-mute-label','#channel-menu-notifications-label'].forEach(selector=>{const node=$(selector);if(node)node.textContent=label})
}
function toggleChannelMute(){
 if(!activeChannel)return;
 const key=`pera:channel-muted:${activeChannel.id}`,muted=localStorage.getItem(key)==='1';
 if(muted)localStorage.removeItem(key);else localStorage.setItem(key,'1');
 updateChannelMuteButton()
}
const CHANNEL_ALBUM_LIMIT=10;
function newChannelDraft(){
 return {photos:[],original:null,file:null,preparing:false,sending:false};
}
let channelDraft=newChannelDraft();
function resetChannelDraft(){
 channelDraft=newChannelDraft();
 $('#channel-post-input').value='';
 renderChannelAttachmentPreview();
}
function renderChannelAttachmentPreview(){
 const box=$('#channel-attachment-preview');
 if(!box)return;
 const {photos,file,preparing,sending}=channelDraft;
 const busy=preparing||sending;
 for(const id of ['#channel-attachment-button','#channel-photo-button','#publish-channel-post'])$(id).disabled=busy;
 $('#channel-post-input').readOnly=sending;
 $('#channel-post-composer').setAttribute('aria-busy',String(busy));
 box.hidden=!busy&&!photos.length&&!file;
 if(box.hidden){box.replaceChildren();return}
 const status=preparing?tr('album_preparing'):sending?tr('album_sending'):'';
 const strip=photos.map(({mediaData,fileName},index)=>
  `<div class="album-preview-photo"><img src="${esc(mediaData)}" alt="${esc(fileName)}">
    <button type="button" data-remove-channel-photo="${index}" aria-label="${esc(tr('remove')+' '+fileName)}" ${busy?'disabled':''}>×</button></div>`
 ).join('');
 const label=status||(file?file.fileName:photos.length===1?tr('photo_message'):tr('album_count',{count:photos.length}));
 box.innerHTML=`<span class="album-preview-label" role="status">${esc(label)}</span>
   ${strip?`<div class="album-preview-strip">${strip}</div>`:''}
   ${!busy&&(file||photos.length>1)?`<button type="button" class="album-clear" id="channel-remove-attachment" aria-label="${esc(tr(file?'remove':'album_clear'))}">×</button>`:''}`;
 if(strip&&!busy)box.querySelector('.album-preview-photo:last-child')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
$('#channel-attachment-preview')?.addEventListener('click',event=>{
 const button=event.target.closest('[data-remove-channel-photo]');
 if(!button||channelDraft.preparing||channelDraft.sending)return;
 channelDraft.photos.splice(Number(button.dataset.removeChannelPhoto),1);
 channelDraft.original=null;
 renderChannelAttachmentPreview();
});
async function prepareChannelAttachment(input){
 const files=Array.from(input.files||[]),draft=channelDraft;
 input.value='';
 if(!files.length||draft.preparing||draft.sending||!activeChannel||!me)return;
 const photos=input.id==='channel-post-photo-input';
 const count=draft.photos.length+files.length;
 if(photos&&count>CHANNEL_ALBUM_LIMIT)return toast(tr('album_limit',{limit:CHANNEL_ALBUM_LIMIT}));
 if(photos&&files.some(file=>file.size>2*1024*1024))return toast(tr('channel_photo_size_error'));
 draft.preparing=true;
 renderChannelAttachmentPreview();
 try{
  if(photos){
   // Decode sequentially so the phone only holds one full-size bitmap at a time.
   const next=draft.photos.slice();
   for(const file of files){
    const mediaData=await compressInlinePhoto(file,count>1);
    if(draft!==channelDraft)return;
    const base=file.name.replace(/\.[^.]*$/,'').slice(0,110)||'photo';
    next.push({kind:'image',mediaData,mimeType:'image/jpeg',fileName:base+'.jpg'});
   }
   // A second pick can turn the original single photo into an album.
   if(draft.original){
    const mediaData=await compressInlinePhoto(draft.original,true);
    if(draft!==channelDraft)return;
    next[0]={...next[0],mediaData};
   }
   draft.original=count===1?files[0]:null;
   draft.photos=next;
   draft.file=null;
  }else{
   const file=files[0];
   if(!allowedChannelFileTypes.has(file.type))throw new Error('file-type');
   if(file.size>160000)throw new Error('file-size');
   const data=await readChannelFile(file);
   if(draft!==channelDraft)return;
   if(data.length>240000)throw new Error('file-size');
   draft.file={kind:'file',mediaData:data,mimeType:file.type,fileName:file.name.slice(0,120)||'file'};
   draft.photos=[];
   draft.original=null;
  }
 }catch(error){
  if(draft!==channelDraft)return;
  console.warn('Kanal eki hazırlanamadı',error);
  toast(tr(photos?'album_invalid':error.message==='file-size'?'channel_attachment_size_error':'channel_attachment_error'));
 }finally{
  draft.preparing=false;
  if(draft===channelDraft)renderChannelAttachmentPreview();
 }
}
async function publishChannelPost(){
 const channel=activeChannel, draft=channelDraft, user=me;
 if(!channel||!user||draft.preparing||draft.sending)return;
 const owner=channel.ownerId===user.uid;
 if(!owner&&!(channel.admins||[]).includes(user.uid))return;
 const text=$('#channel-post-input').value.trim();
 const attachments=draft.photos.length?draft.photos:[draft.file];
 if((!text&&!attachments[0])||text.length>1000)return;
 draft.sending=true;
 renderChannelAttachmentPreview();
 try{
  const parent=doc(db,'channels',channel.id);
  const posts=collection(parent,'posts'),batch=writeBatch(db);
  // A shared prefix and batch timestamp group ordinary image posts for older clients.
  const first=doc(posts),count=attachments.length;
  attachments.forEach((attachment,index)=>{
   const ref=count===1?first:doc(posts,`album_${first.id}_${count}_${index}`);
   const post={authorId:user.uid,authorName:name(user).slice(0,32),text:index===0?text:'',createdAt:serverTimestamp()};
   if(attachment)Object.assign(post,attachment);
   batch.set(ref,post);
  });
  // Only the owner can update the parent channel.
  if(owner){
   const preview=text||(count>1?'📷 '+tr('album_count',{count}):draft.file?'📎 '+tr('file_label'):'📷 '+tr('photo_message'));
   batch.update(parent,{lastMessage:preview.slice(0,80),updatedAt:serverTimestamp()});
  }
  await batch.commit();
  if(draft===channelDraft)resetChannelDraft();
 }catch(error){
  console.warn('Kanal gönderisi paylaşılamadı',error);
  if(draft===channelDraft){
   draft.sending=false;
   renderChannelAttachmentPreview();
   toast(tr('channel_post_error')+' '+(error?.code||''));
  }
 }
}

async function readChannelFile(file){
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(new Error('file-read'));reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(new Error('file-read'));reader.readAsDataURL(file)})
}
const allowedChannelFileTypes=new Set(['application/pdf','text/plain','text/csv','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation']);
document.addEventListener('change',event=>{const input=event.target;if(input.matches('#channel-post-file-input,#channel-post-photo-input'))prepareChannelAttachment(input)});
async function leaveActiveChannel(){
 const channel=activeChannel;if(!channel||!me||channel.ownerId===me.uid||!(channel.members||[]).includes(me.uid))return;
 try{await updateDoc(doc(db,'channels',channel.id),{members:arrayRemove(me.uid),admins:arrayRemove(me.uid),updatedAt:serverTimestamp()});channels=channels.filter(item=>item.id!==channel.id);activeChannel=null;activeChannelInviteToken='';$('#channel-options-menu').hidden=true;$('#channel-view-modal').classList.remove('open');renderChannels();toast(tr('channel_left'))}
 catch(error){console.warn('Kanaldan çıkılamadı',error);toast(tr('channel_leave_error')+' '+(error?.code||''))}
}
function pinScrollToLatestOnMedia(root,selector){if(!root||root.dataset.scrollPinBound==='true')return;const pin=()=>{root.scrollTop=root.scrollHeight};const isMedia=event=>event.target?.matches?.(selector);root.addEventListener('load',event=>{if(isMedia(event))pin()},true);root.addEventListener('loadedmetadata',event=>{if(isMedia(event))pin()},true);root.dataset.scrollPinBound='true'}
// Keep the oldest visible album together across the 50-post boundary.
function channelPostRows(docs){
 const rows=[],albums=new Map();
 docs.forEach((item,position)=>{
  const post=item.data({serverTimestamps:'estimate'});
  const match=post.kind==='image'&&isInlinePhoto(post.mediaData)
   && /^album_([a-zA-Z0-9]{20})_([2-9]|10)_([0-9])$/.exec(item.id);
  const entry={id:item.id,post};
  if(!match||Number(match[3])>=Number(match[2])){
   if(position<50)rows.push([entry]);
   return;
  }
  const key=JSON.stringify([match[1],match[2],post.authorId,post.createdAt?.seconds,post.createdAt?.nanoseconds]);
  let row=albums.get(key);
  if(!row){
   if(position>=50)return;
   row=[];
   rows.push(row);
   albums.set(key,row);
  }
  entry.index=Number(match[3]);
  row.push(entry);
 });
 return rows.reverse().map(row=>row.sort((a,b)=>a.index-b.index));
}
function renderChannelPost(row,canDelete){
 const {id,post}=row[0],album=row.length>1;
 let media='';
 if(album){
  const tiles=row.map(({post:photo},index)=>{
   const label=tr('album_position',{index:index+1,count:row.length});
   return `<button type="button" class="album-tile" aria-label="${esc(label)}"><img class="channel-post-media" src="${esc(photo.mediaData)}" alt="${esc(label)}" data-media-name="${esc(photo.fileName)}"></button>`;
  });
  media=`<div class="channel-album" data-count="${row.length}" role="group" aria-label="${esc(tr('album_count',{count:row.length}))}">${tiles.join('')}</div>`;
 }else if(post.kind==='image'&&isInlinePhoto(post.mediaData)){
  const label=esc(post.fileName||tr('channel_photo'));
  media=`<img class="channel-post-media" data-media-name="${label}" src="${esc(post.mediaData)}" alt="${label}" style="display:block;max-width:100%;max-height:360px;margin-top:8px;border-radius:10px;object-fit:contain">`;
 }else if(post.kind==='file'&&typeof post.mediaData==='string'){
  media=`<a href="${esc(post.mediaData)}" download="${esc(post.fileName||'file')}" style="display:inline-block;margin-top:8px;color:var(--accent)">📎 ${esc(post.fileName||tr('channel_attachment'))}</a>`;
 }
 const label=esc(tr(album?'album_delete':'delete_channel_post'));
 const action=album?`data-delete-album="${esc(JSON.stringify(row.map(entry=>entry.id)))}"`:`data-channel-post-delete="${esc(id)}"`;
 const remove=canDelete?`<button type="button" class="channel-post-delete" ${action} aria-label="${label}" title="${label}">🗑</button>`:'';
 const caption=post.text?`<div class="channel-caption">${esc(post.text)}</div>`:'';
 return `<article class="channel-post${album?' channel-album-post':''}">${caption}${media}<div class="channel-post-footer"><small>${esc(timeVal(post.createdAt))}</small>${remove}</div></article>`;
}
$('#channel-posts')?.addEventListener('click',async event=>{
 const tile=event.target.closest('.album-tile');
 if(tile){
  event.stopPropagation();
  const image=tile.querySelector('img');
  openMediaViewer('image',image.src,image.dataset.mediaName);
  return;
 }
 const remove=event.target.closest('[data-delete-album]'),channel=activeChannel;
 if(!remove||!channel||channel.ownerId!==me?.uid||!needLogin())return;
 const ids=JSON.parse(remove.dataset.deleteAlbum);
 if(!window.confirm(tr('album_delete_confirm',{count:ids.length})))return;
 try{
  const batch=writeBatch(db);
  ids.forEach(id=>batch.delete(doc(db,'channels',channel.id,'posts',id)));
  await batch.commit();
  toast(tr('channel_post_deleted'));
 }catch(error){
  console.warn('Albüm silinemedi',error);
  toast(tr('channel_post_delete_error'));
 }
});
async function renderChannelPosts(channel){
 if(unsubChannelPosts){unsubChannelPosts();unsubChannelPosts=null}
 const root=$('#channel-posts'),composer=$('#channel-post-composer'),memberBar=$('#channel-member-bar');
 pinScrollToLatestOnMedia(root,'.channel-post-media');
 root.innerHTML=`<p class="empty">${tr('loading')}</p>`;
 const canPublish=channel.ownerId===me.uid||(channel.admins||[]).includes(me.uid);
 const canDeletePosts=channel.ownerId===me.uid;
 composer.hidden=!canPublish;
 memberBar.hidden=canPublish||!(channel.members||[]).includes(me.uid);
 const postRef=collection(db,'channels',channel.id,'posts');
 unsubChannelPosts=onSnapshot(query(postRef,orderBy('createdAt','desc'),limit(50+CHANNEL_ALBUM_LIMIT-1)),snap=>{
  root.innerHTML=channelPostRows(snap.docs).map(row=>renderChannelPost(row,canDeletePosts)).join('')||`<p class="empty">${tr('no_messages')}</p>`;
  filterChannelPosts($('#channel-post-search')?.value||'');root.scrollTop=root.scrollHeight;requestAnimationFrame(()=>{root.scrollTop=root.scrollHeight})
 },()=>{root.innerHTML=`<p class="empty">${tr('channel_posts_error')}</p>`})
}
$('#channel-post-search')?.addEventListener('input',event=>filterChannelPosts(event.target.value));$('#channel-list-search')?.addEventListener('input',()=>renderChannels());
async function openChannel(channelId,inviteToken=new URL(location.href).searchParams.get('invite')||''){if(!needLogin())return;let channel=channels.find(item=>item.id===channelId),channelSnap;if(inviteToken&&!(channel?.members||[]).includes(me.uid)){try{channelSnap=await joinPrivateChannel(channelId,inviteToken);channel=channelSnap.exists()?{id:channelSnap.id,...channelSnap.data()}:null}catch(error){console.warn('Kanal daveti kabul edilmedi',error)}}if(!channel){try{channelSnap=await getDoc(doc(db,'channels',channelId));if(channelSnap.exists())channel={id:channelSnap.id,...channelSnap.data()}}catch{}}if(channel&&(channel.bannedUsers||[]).includes(me.uid))return toast(tr('channel_not_found'));if(!channel||(channel.visibility==='private'&&!(channel.members||[]).includes(me.uid)))return toast(tr('channel_not_found'));cacheJoinedChannel(channel);if(activeChannel?.id!==channel.id)resetChannelDraft();activeChannel=channel;const searchWrap=$('#channel-search-wrap'),searchInput=$('#channel-post-search');searchWrap.hidden=true;searchInput.value='';$('#channel-search-toggle')?.setAttribute('aria-expanded','false');activeChannelInviteToken=channel.visibility==='private'?(channel.inviteToken||''):'';$('#channel-view-title').textContent=channel.name;setAvatarContent($('#channel-view-avatar'),channel.photoData,(channel.name||'P').slice(0,1).toLocaleUpperCase());$('#channel-view-subscribers').textContent=tr('channel_subscriber_count',{count:(channel.members||[]).length});$('#edit-channel').hidden=channel.ownerId!==me.uid;$('#channel-menu').hidden=channel.ownerId===me.uid;updateChannelMuteButton();$('#channel-view-description').textContent=channel.description||'';const joinButton=$('#join-public-channel');joinButton.hidden=channel.visibility!=='public'||channel.ownerId===me.uid||(channel.members||[]).includes(me.uid);const welcome=$('#channel-view-welcome');welcome.textContent=channel.welcomeMessage||'';welcome.hidden=!channel.welcomeEnabled||!(channel.members||[]).includes(me.uid)||!channel.welcomeMessage;$('#channel-view-type').textContent=tr(channel.visibility==='public'?'channel_type_public':'channel_type_private');$('#channel-view-private-note').hidden=channel.visibility!=='private';$('#channel-view-private-note').textContent=tr('private_channel_note');$('#channel-view-modal').classList.add('open');renderChannelPosts(channel)}
const openChannelBase=openChannel;
openChannel=async(...args)=>{await openChannelBase(...args);const opened=$('#channel-view-modal')?.classList.contains('open'),owner=opened&&activeChannel?.ownerId===me?.uid,member=opened&&(activeChannel?.members||[]).includes(me?.uid),button=$('#edit-channel'),menuButton=$('#channel-menu'),options=$('#channel-options-menu'),share=$('#channel-share-action'),leave=$('#channel-leave-action'),notifications=$('#channel-menu-notifications');if(button)button.hidden=!owner;if(menuButton){menuButton.hidden=!opened;menuButton.setAttribute('aria-expanded','false')}if(options)options.hidden=true;if(share)share.hidden=!opened||(!activeChannel||(activeChannel.visibility!=='public'&&!activeChannelInviteToken));if(leave)leave.hidden=!opened||owner||!member;if(notifications)notifications.hidden=!opened||!member;updateChannelMuteButton()};
const createChannelBase=createChannel;
createChannel=async()=>editingChannel?saveChannelEdits():createChannelBase();
window.peraChannelActions={openCreator(event){event?.preventDefault();event?.stopPropagation();try{if(!me&&auth.currentUser)me=auth.currentUser;if(!me){toast(tr('login_needed_action')+' (auth-not-ready)');return}openChannelCreator();if(!$('#create-channel-modal').classList.contains('open'))toast(tr('channel_create_error')+' (form-did-not-open)')}catch(error){console.error('Kanal formu açılamadı',error);toast(tr('channel_create_error')+' ('+(error?.message||'unknown')+')')}},openEditor(event){event?.preventDefault();event?.stopPropagation();$('#channel-options-menu').hidden=true;$('#channel-menu')?.setAttribute('aria-expanded','false');try{if(!me&&auth.currentUser)me=auth.currentUser;if(!me){toast(tr('login_needed_action')+' (auth-not-ready)');return}if(!activeChannel){toast(tr('channel_not_found')+' (active-channel-missing)');return}if(activeChannel.ownerId!==me.uid){toast(tr('channel_update_error')+' (not-channel-owner)');return}openChannelEditor(activeChannel);if(!$('#create-channel-modal').classList.contains('open'))toast(tr('channel_update_error')+' (form-did-not-open)')}catch(error){console.error('Kanal ayarları açılamadı',error);toast(tr('channel_update_error')+' ('+(error?.message||'unknown')+')')}},async save(event){event?.preventDefault();event?.stopPropagation();const button=$('#create-channel');if(!button||button.disabled)return;button.disabled=true;try{if(editingChannel)await saveChannelEdits();else await createChannel()}catch(error){console.error('Kanal işlemi tamamlanamadı',error);toast(tr(editingChannel?'channel_update_error':'channel_create_error')+' '+(error?.code||error?.message||''))}finally{button.disabled=false}}};


document.addEventListener('change',async event=>{const input=event.target;if(!input.matches('#account-photo-input,#channel-photo-input'))return;const file=input.files?.[0];if(!file)return;try{input.dataset.photoData=await compressInlinePhoto(file);if(input.id==='account-photo-input')showPhotoPreviewFromInput(input,'#account-photo-preview','#remove-account-photo');else showPhotoPreviewFromInput(input,'#channel-photo-preview','#remove-channel-photo')}catch(error){console.warn('Fotoğraf küçültülemedi',error);input.value='';delete input.dataset.photoData;if(input.id==='account-photo-input')setPhotoPreview('#account-photo-preview',me?.photoData);else setPhotoPreview('#channel-photo-preview',editingChannel?.photoData);toast(tr('photo_processing_error'))}});
document.addEventListener('pera:languagechange',()=>{if(!$('#create-channel-modal')?.classList.contains('open'))return;$('#channel-settings-title').textContent=tr(editingChannel?'edit_channel':'channel_settings');$('#create-channel').textContent=tr(editingChannel?'save_channel_changes':'create_channel');if(editingChannel)updateChannelManagerCounts()});
function updateChannelLinkPreview(){const slug=$('#channel-slug-input')?.value.trim().toLowerCase();$('#channel-link-preview').textContent=slug?`${location.origin}${location.pathname}?channel=${encodeURIComponent(slug)}`:''}
function channelMembers(channel){return Array.isArray(channel?.members)?channel.members:[channel?.ownerId].filter(Boolean)}
function channelAdmins(channel){return Array.isArray(channel?.admins)?channel.admins:[channel?.ownerId].filter(Boolean)}
function updateChannelManagerCounts(channel=editingChannel){if(!channel)return;$('#channel-admins-count').textContent=String(channelAdmins(channel).length);$('#channel-subscribers-count').textContent=String(channelMembers(channel).length);$('#channel-removed-count').textContent=String((channel.bannedUsers||[]).length);$('#channel-reactions-value').textContent=tr(channel.reactionMode==='none'?'channel_reactions_off':channel.reactionMode==='subscribers'?'channel_reactions_subscribers':'channel_reactions_all');$('#channel-welcome-value').textContent=tr(channel.welcomeEnabled?'channel_welcome_on':'channel_welcome_off')}
function showChannelManageMenu(){const menu=$('#channel-manage-menu'),detail=$('#channel-manage-detail');if(menu)menu.hidden=false;if(detail){detail.hidden=true;detail.innerHTML='';delete detail.dataset.requestToken}updateChannelManagerCounts()}
function showChannelManageDetail(title,body){const menu=$('#channel-manage-menu'),detail=$('#channel-manage-detail');if(menu)menu.hidden=true;if(detail){detail.dataset.requestToken=String(++channelManageRequestId);detail.innerHTML=`<button type="button" class="channel-manage-back" data-channel-back>‹ ${tr('channel_manager_back')}</button><h3>${esc(title)}</h3>${body}`;detail.hidden=false}}
async function channelUserRows(ids,action,actionLabel,activeIds=[]){const rows=await Promise.all([...new Set(ids)].map(async uid=>{let user={};try{const snap=await getDoc(doc(db,'users',uid));if(snap.exists())user=snap.data()}catch{}const owner=uid===editingChannel?.ownerId,admin=channelAdmins(editingChannel).includes(uid),button=action&&!owner?`<button type="button" data-${action}="${esc(uid)}">${tr(action==='channel-admin'&&admin?'channel_remove_admin':actionLabel)}</button>`:'',role=owner?tr('channel_owner'):admin?tr('channel_admin_badge'):'';return `<div class="channel-manage-person"><span>${esc(user.displayName||user.handle||uid)}${user.handle&&user.displayName?` · @${esc(user.handle)}`:''}${role?` · ${role}`:''}</span>${button}</div>`}));return rows.join('')||`<p class="empty">${tr('channel_no_users')}</p>`}

async function openChannelManageSection(section){const channel=editingChannel;if(!channel||channel.ownerId!==me?.uid)return;const reactions=channel.reactionMode||'all';if(section==='reactions'){showChannelManageDetail(tr('channel_reactions'),`<label>${tr('channel_reactions')}<select id="channel-reaction-mode"><option value="all" ${reactions==='all'?'selected':''}>${tr('channel_reactions_all')}</option><option value="subscribers" ${reactions==='subscribers'?'selected':''}>${tr('channel_reactions_subscribers')}</option><option value="none" ${reactions==='none'?'selected':''}>${tr('channel_reactions_off')}</option></select></label><button class="primary" type="button" data-channel-save="reactions">${tr('channel_save')}</button>`);return}if(section==='welcome'){showChannelManageDetail(tr('channel_welcome'),`<label class="settings-choice"><input id="channel-welcome-enabled" type="checkbox" ${channel.welcomeEnabled?'checked':''}><span>${tr('channel_welcome_on')}</span></label><label>${tr('channel_welcome_text')}<textarea id="channel-welcome-text" maxlength="200">${esc(channel.welcomeMessage||'')}</textarea></label><button class="primary" type="button" data-channel-save="welcome">${tr('channel_save')}</button>`);return}if(section==='admins'||section==='subscribers'){ const isAdmins=section==='admins',title=tr(isAdmins?'channel_admins':'channel_subscribers'),help=tr(isAdmins?'channel_admins_help':'channel_subscribers_help'),channelId=channel.id; showChannelManageDetail(title,`<p class="subtle">${tr('loading')}</p>`); const detail=$('#channel-manage-detail'),requestToken=detail?.dataset.requestToken; try{  const rows=await channelUserRows(channelMembers(channel),isAdmins?'channel-admin':'channel-ban',isAdmins?'channel_make_admin':'channel_remove_user',isAdmins?channelAdmins(channel):[]);  if(!detail||detail.hidden||detail.dataset.requestToken!==requestToken||editingChannel?.id!==channelId)return;  detail.innerHTML=`<button type="button" class="channel-manage-back" data-channel-back>‹ ${tr('channel_manager_back')}</button><h3>${esc(title)}</h3><p class="subtle">${esc(help)}</p>${rows}` }catch(error){  console.warn('Kanal üye listesi yüklenemedi',error);  if(detail&&!detail.hidden&&detail.dataset.requestToken===requestToken&&editingChannel?.id===channelId)detail.innerHTML=`<button type="button" class="channel-manage-back" data-channel-back>‹ ${tr('channel_manager_back')}</button><h3>${esc(title)}</h3><p class="empty">${tr('channel_manage_error')}</p>` } return}if(section==='removed'){const rows=await channelUserRows(channel.bannedUsers||[],'channel-unban','channel_unban');showChannelManageDetail(tr('channel_removed_users'),rows);return}if(section==='stats'){try{const snap=await getCountFromServer(collection(db,'channels',channel.id,'posts'));showChannelManageDetail(tr('channel_statistics'),`<div class="channel-manage-stat"><span>${tr('channel_subscribers')}</span><b>${channelMembers(channel).length}</b></div><div class="channel-manage-stat"><span>${tr('channel_total_posts')}</span><b>${snap.data().count}</b></div><div class="channel-manage-stat"><span>${tr('channel_visibility')}</span><b>${tr(channel.visibility==='public'?'channel_type_public':'channel_type_private')}</b></div>`)}catch{showChannelManageDetail(tr('channel_statistics'),`<p class="empty">${tr('channel_manage_error')}</p>`)}return}if(section==='actions'){try{const snap=await getDocs(query(collection(db,'channels',channel.id,'actions'),orderBy('createdAt','desc'),limit(20)));const rows=snap.docs.map(item=>{const data=item.data();return `<div class="channel-manage-person"><span>${esc(data.action||tr('channel_updated'))}</span><small>${esc(timeVal(data.createdAt))}</small></div>`}).join('')||`<p class="empty">${tr('channel_no_actions')}</p>`;showChannelManageDetail(tr('channel_recent_actions'),rows)}catch{showChannelManageDetail(tr('channel_recent_actions'),`<p class="empty">${tr('channel_manage_error')}</p>`)}return}if(section==='community'){if(channel.visibility!=='public'){showChannelManageDetail(tr('channel_add_community'),`<p class="empty">${tr('channel_community_public_only')}</p>`);return}try{const snap=await getDocs(query(collection(db,'groups'),where('members','array-contains',me.uid),limit(100))),groups=snap.docs.map(item=>({id:item.id,...item.data()})).filter(group=>group.creatorId===me.uid);const options=groups.map(group=>`<option value="${esc(group.id)}" ${group.id===channel.communityGroupId?'selected':''}>${esc(group.name||tr('group_chat'))}</option>`).join('');showChannelManageDetail(tr('channel_add_community'),`<label>${tr('channel_community_select')}<select id="channel-community-select"><option value="">${tr('channel_community_none')}</option>${options}</select></label><p class="subtle">${tr('channel_community_help')}</p><button class="primary" type="button" data-channel-save="community">${tr('channel_save')}</button>`)}catch{showChannelManageDetail(tr('channel_add_community'),`<p class="empty">${tr('channel_manage_error')}</p>`)}return}if(section==='delete'){showChannelManageDetail(tr('channel_delete'),`<p class="channel-manage-warning">${tr('channel_delete_warning')}</p><label>${tr('channel_delete_type')}<input id="channel-delete-name" type="text" autocomplete="off"></label><button class="primary channel-delete-row" type="button" data-channel-delete>${tr('channel_delete')}</button>`);return}if(section==='affiliate'){showChannelManageDetail(tr('channel_affiliate'),`<p class="empty">${tr('channel_affiliate_later')}</p>`);return}if(section==='appearance'||section==='translate')toast(tr('channel_premium_locked'))}
async function saveChannelManagement(changes,action){const channel=editingChannel;if(!channel||channel.ownerId!==me?.uid||!needLogin())return null;try{await updateDoc(doc(db,'channels',channel.id),{...changes,updatedAt:serverTimestamp()});editingChannel={...channel,...changes};if(activeChannel?.id===channel.id){activeChannel=editingChannel;const welcome=$('#channel-view-welcome');if(welcome){welcome.textContent=editingChannel.welcomeMessage||'';welcome.hidden=!editingChannel.welcomeEnabled||!(editingChannel.members||[]).includes(me.uid)||!editingChannel.welcomeMessage}if('reactionMode' in changes)renderChannelPosts(editingChannel)}channels=channels.map(item=>item.id===channel.id?editingChannel:item);renderChannels();if(chatPeer?.group&&(chatPeer.groupId===channel.communityGroupId||chatPeer.groupId===changes.communityGroupId))renderCommunityChannels(chatPeer.groupId);updateChannelManagerCounts(editingChannel);try{await addDoc(collection(db,'channels',channel.id,'actions'),{actorId:me.uid,action,createdAt:serverTimestamp()})}catch(error){console.warn('Kanal eylemi günlüğe eklenemedi',error)}toast(tr('channel_settings_saved'));return editingChannel}catch(error){console.warn('Kanal yönetim ayarı kaydedilemedi',error);toast(tr('channel_manage_error')+' '+(error?.code||''));return null}}
async function toggleChannelAdmin(uid){const channel=editingChannel;if(!channel||uid===channel.ownerId)return;const admins=new Set(channelAdmins(channel));if(admins.has(uid))admins.delete(uid);else admins.add(uid);const updated=await saveChannelManagement({admins:[...admins]},tr(admins.has(uid)?'channel_admin_added':'channel_admin_removed'));if(updated)await openChannelManageSection('admins')}
async function banChannelMember(uid){const channel=editingChannel;if(!channel||uid===channel.ownerId)return;const banned=new Set(channel.bannedUsers||[]);banned.add(uid);const updated=await saveChannelManagement({members:channelMembers(channel).filter(id=>id!==uid),admins:channelAdmins(channel).filter(id=>id!==uid),bannedUsers:[...banned]},tr('channel_user_removed'));if(updated)await openChannelManageSection('subscribers')}
async function unbanChannelMember(uid){const channel=editingChannel;if(!channel)return;const updated=await saveChannelManagement({bannedUsers:(channel.bannedUsers||[]).filter(id=>id!==uid)},tr('channel_user_unbanned'));if(updated)await openChannelManageSection('removed')}
async function joinPublicChannel(){const channel=activeChannel;if(!me||!channel||channel.visibility!=='public'||(channel.bannedUsers||[]).includes(me.uid))return toast(tr('channel_not_found'));try{await updateDoc(doc(db,'channels',channel.id),{members:arrayUnion(me.uid),updatedAt:serverTimestamp()});const snap=await getDoc(doc(db,'channels',channel.id));if(snap.exists()){const updated={id:snap.id,...snap.data()};activeChannel=updated;cacheJoinedChannel(updated);await openChannel(updated.id,'')}toast(tr('channel_joined'))}catch(error){console.warn('Kanala katılım başarısız',error);toast(tr('channel_manage_error'))}}
async function deleteChannelPost(postId){const channel=activeChannel;if(!channel||channel.ownerId!==me?.uid||!needLogin()||!window.confirm(tr('confirm_delete_channel_post')))return;try{await deleteDoc(doc(db,'channels',channel.id,'posts',postId));toast(tr('channel_post_deleted'))}catch(error){console.warn('Kanal gönderisi silinemedi',error);toast(tr('channel_post_delete_error')+' '+(error?.code||''))}}
async function deleteManagedChannel(){
 const channel=editingChannel;
 if(!channel)return toast(tr('channel_not_found'));
 if(channel.ownerId!==me?.uid)return toast(tr('channel_delete_owner_only'));
 if(!window.confirm(tr('channel_delete_warning')))return;
 let stage='kanal gönderileri okunuyor';
 try{
  const posts=await getDocs(collection(db,'channels',channel.id,'posts'));
  stage='kanal eylemleri okunuyor';
  const actions=await getDocs(collection(db,'channels',channel.id,'actions'));
  stage='gönderiler ve eylemler siliniyor';
  // Eski canlı Firebase kuralı tepkileri okumayı reddetse de sahip kanalı silebilsin.
  const refs=[...posts.docs,...actions.docs].map(item=>item.ref);
  for(let i=0;i<refs.length;i+=400){stage='alt kayıtlar siliniyor';const batch=writeBatch(db);refs.slice(i,i+400).forEach(ref=>batch.delete(ref));await batch.commit()}
  if(channel.inviteToken){stage='davet kaydı siliniyor';await deleteDoc(doc(db,'channelInvites',channel.inviteToken))}
  stage='ana kanal kaydı siliniyor';
  await deleteDoc(doc(db,'channels',channel.id));
  channels=channels.filter(item=>item.id!==channel.id);editingChannel=null;activeChannel=null;
  $('#create-channel-modal').classList.remove('open');$('#channel-view-modal').classList.remove('open');renderChannels();toast(tr('channel_deleted'))
 }catch(error){console.warn('Kanal silinemedi',stage,error);toast(`${tr('channel_delete_error')} (${stage}; ${error?.code||'bilinmiyor'})`)}
}
document.addEventListener('click',async event=>{const editorModal=$('#create-channel-modal'),closeEditor=event.target.closest('#create-channel-modal [data-close]')||event.target===editorModal;if(closeEditor&&editingChannel){const channelId=editingChannel.id;editingChannel=null;setTimeout(()=>openChannel(channelId,''),0);return}const menuToggle=event.target.closest('#channel-menu'),optionsMenu=$('#channel-options-menu');if(menuToggle){if(optionsMenu){optionsMenu.hidden=!optionsMenu.hidden;menuToggle.setAttribute('aria-expanded',String(!optionsMenu.hidden))}return}if(event.target.closest('#edit-channel')){if(optionsMenu)optionsMenu.hidden=true;$('#channel-menu')?.setAttribute('aria-expanded','false');await openChannelEditor(activeChannel);return}if(!event.target.closest('#channel-options-menu')&&optionsMenu&&!optionsMenu.hidden){optionsMenu.hidden=true;$('#channel-menu')?.setAttribute('aria-expanded','false')}const channelPostDelete=event.target.closest('[data-channel-post-delete]');if(channelPostDelete){await deleteChannelPost(channelPostDelete.dataset.channelPostDelete);return}if(event.target.closest('#remove-account-photo')){const input=$('#account-photo-input');input.value='';input.dataset.photoData='';setPhotoPreview('#account-photo-preview','');event.target.closest('#remove-account-photo').hidden=true;return}if(event.target.closest('#remove-channel-photo')){const input=$('#channel-photo-input');input.value='';input.dataset.photoData='';setPhotoPreview('#channel-photo-preview','');event.target.closest('#remove-channel-photo').hidden=true;return}if(event.target.closest('#channel-leave-action')){if(optionsMenu)optionsMenu.hidden=true;$('#channel-menu')?.setAttribute('aria-expanded','false');await leaveActiveChannel();return}if(event.target.closest('#channel-attachment-button')){$('#channel-post-file-input')?.click();return}if(event.target.closest('#channel-photo-button')){$('#channel-post-photo-input')?.click();return}if(event.target.closest('#channel-remove-attachment')){if(!channelDraft.preparing&&!channelDraft.sending){channelDraft=newChannelDraft();renderChannelAttachmentPreview()}return}if(event.target.closest('[data-channel-share]')){if(optionsMenu)optionsMenu.hidden=true;$('#channel-menu')?.setAttribute('aria-expanded','false');if(activeChannel){const url=channelUrl(activeChannel,activeChannelInviteToken);if(navigator.share){try{await navigator.share({title:activeChannel.name,text:activeChannel.name,url})}catch(error){if(error?.name==='AbortError')return;try{await navigator.clipboard.writeText(url);toast(tr('channel_link_copied'))}catch{toast(url)}}}else{try{await navigator.clipboard.writeText(url);toast(tr('channel_link_copied'))}catch{toast(url)}}}return}if(event.target.closest('[data-channel-search-toggle]')){const toggle=event.target.closest('[data-channel-search-toggle]'),wrap=$('#channel-search-wrap'),input=$('#channel-post-search'),opening=wrap.hidden;wrap.hidden=!opening;toggle.setAttribute('aria-expanded',String(opening));if(opening)input.focus();else{input.value='';filterChannelPosts('')}return}if(event.target.closest('[data-channel-mute-toggle]')){toggleChannelMute();return}if(event.target.closest('#join-public-channel')){await joinPublicChannel();return}if(event.target.closest('[data-channel-back]')){showChannelManageMenu();return}const section=event.target.closest('[data-channel-section]');if(section){await openChannelManageSection(section.dataset.channelSection);return}const save=event.target.closest('[data-channel-save]');if(save){if(save.dataset.channelSave==='reactions'){const updated=await saveChannelManagement({reactionMode:$('#channel-reaction-mode').value},tr('channel_reactions'));if(updated)await openChannelManageSection('reactions')}else if(save.dataset.channelSave==='welcome'){const updated=await saveChannelManagement({welcomeEnabled:$('#channel-welcome-enabled').checked,welcomeMessage:$('#channel-welcome-text').value.trim()},tr('channel_welcome'));if(updated)await openChannelManageSection('welcome')}else if(save.dataset.channelSave==='community'){const select=$('#channel-community-select');const updated=await saveChannelManagement({communityGroupId:select.value},tr('channel_add_community'));if(updated)await openChannelManageSection('community')}return}const admin=event.target.closest('[data-channel-admin]');if(admin){await toggleChannelAdmin(admin.dataset.channelAdmin);return}const ban=event.target.closest('[data-channel-ban]');if(ban){await banChannelMember(ban.dataset.channelBan);return}const unban=event.target.closest('[data-channel-unban]');if(unban){await unbanChannelMember(unban.dataset.channelUnban);return}if(event.target.closest('[data-channel-delete]'))await deleteManagedChannel()});
function generatedChannelSlug(value){const slug=value.toLocaleLowerCase('tr').replace(/[çğıöşü]/g,char=>({ç:'c',ğ:'g',ı:'i',ö:'o',ş:'s',ü:'u'}[char])).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,32);return slug&&slug.length<5?`${slug}_pera`.slice(0,32):slug}
$('#channel-name-input')?.addEventListener('input',event=>{if(editingChannel||channelSlugEdited)return;const input=$('#channel-slug-input');if(input){input.value=generatedChannelSlug(event.target.value);updateChannelLinkPreview()}});
document.addEventListener('pera:languagechange',()=>{renderChannelAttachmentPreview();renderConversationList().catch(()=>{});renderChannels();if(activeChannel){$('#channel-view-subscribers').textContent=tr('channel_subscriber_count',{count:(activeChannel.members||[]).length});updateChannelMuteButton()}if(me){loadPeople($('#search-input')?.value||'');renderActivity();renderProfile()}if(chatPeer)showChatPane(chatPeer)});
async function renderConversationList(){
 const root=$('#conversations');if(!root)return;
 if(!me){root.innerHTML=`<p class="empty">${tr('login_needed')}</p>`;const invites=$('#group-invitations');if(invites)invites.innerHTML='';return}
 const version=++conversationRenderVersion,language=window.PeraI18n?.language||'tr',search=($('#conversation-search')?.value||'').trim().toLocaleLowerCase(language);
 const dms=await Promise.all(directConversations.map(async item=>{const peer=item.data.members.find(x=>x!==me?.uid);if(!peer)return null;const user=people.find(p=>p.uid===peer)||await getDoc(doc(db,'users',peer)).then(s=>s.exists()?{uid:peer,...s.data()}:null);if(!user)return null;const title=user.displayName||user.handle||tr('user');return {type:'direct',id:peer,conversationId:item.id,title,avatar:title[0]||'P',photoData:user.photoData||'',preview:item.data.lastMessage||tr('no_messages'),time:item.data.updatedAt||item.data.createdAt,search:`${title} ${user.handle||''} ${item.data.lastMessage||''}`.toLocaleLowerCase(language)}}));
 const groups=groupConversations.map(item=>({type:'group',id:item.id,title:item.name||tr('group_chat'),avatar:(item.name||'G')[0],preview:item.lastMessage||tr('no_messages'),time:item.updatedAt||item.createdAt,members:item.members||[],search:`${item.name||''} ${item.lastMessage||''}`.toLocaleLowerCase(language)}));
 const channelMap=new Map([...ownedChannels,...memberChannels].map(item=>[item.id,item]));
 const channelRows=[...channelMap.values()].map(item=>({type:'channel',id:item.id,title:item.name||tr('channel_type_public'),avatar:(item.name||'P')[0],photoData:item.photoData||'',preview:item.lastMessage||tr('no_messages'),time:item.updatedAt||item.createdAt,search:`${item.name||''} ${item.description||''} ${item.lastMessage||''}`.toLocaleLowerCase(language)}));
 if(version!==conversationRenderVersion)return;
 const rows=[...dms.filter(Boolean),...groups,...channelRows].filter(item=>(item.type==='channel'||!isChatHidden(item.type,item.conversationId||item.id,item.time))&&(!search||item.search.includes(search))).sort((a,b)=>(b.time?.toMillis?.()||0)-(a.time?.toMillis?.()||0)).map(item=>item.type==='group'
  ?`<button class="conversation-row" data-open-group data-group-id="${esc(item.id)}">${avatarMarkup('',item.avatar,'avatar group-avatar')}<div class="person-meta"><div class="author">${esc(item.title)}</div><div class="subtle">${esc(item.preview)}</div></div><span class="conversation-time">${esc(conversationTime(item.time))}</span></button>`
  :item.type==='channel'
   ?`<button class="conversation-row" data-open-channel="${esc(item.id)}">${avatarMarkup(item.photoData,item.avatar)}<div class="person-meta"><div class="author">${esc(item.title)}</div><div class="subtle">${esc(tr('channel_conversation_preview',{message:item.preview}))}</div></div><span class="conversation-time">${esc(conversationTime(item.time))}</span></button>`
   :`<button class="conversation-row" data-user="${esc(item.id)}" data-open-chat>${avatarMarkup(item.photoData,item.avatar)}<div class="person-meta"><div class="author">${esc(item.title)}</div><div class="subtle">${esc(item.preview)}</div></div><span class="conversation-time">${esc(conversationTime(item.time))}</span></button>`);
 root.innerHTML=(rows.length?rows.join(''):`<p class="empty">${tr('no_conversations')}</p>`);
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
  groupConversations=[...groupConversations.filter(group=>group.id!==groupRef.id),{id:groupRef.id,...groupData,createdAt:Timestamp.now(),updatedAt:Timestamp.now()}];
  renderConversationList().catch(()=>{});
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
  const batch=writeBatch(db);batch.update(inviteRef,{status:'accepted',respondedAt:serverTimestamp()});batch.update(groupRef,{members:[...members,me.uid],updatedAt:serverTimestamp()});batch.set(doc(groupRef,'members',me.uid),{uid:me.uid,groupId:invite.groupId,role:'member',joinedAt:serverTimestamp()});await batch.commit();groupConversations=[...groupConversations.filter(group=>group.id!==invite.groupId),{id:invite.groupId,...groupSnap.data(),members:[...members,me.uid],updatedAt:Timestamp.now()}];renderConversationList().catch(()=>{});
 }catch(error){console.warn('Grup daveti yanıtlanamadı',error);toast(tr('group_invite_error'))}
}
function renderChatThread(content){const thread=$('#chat-thread');pinScrollToLatestOnMedia(thread,'.chat-media,.chat-audio');thread.innerHTML=content;thread.dataset.chatReady='true';thread.scrollTop=thread.scrollHeight;requestAnimationFrame(()=>{thread.scrollTop=thread.scrollHeight})}
function showChatPane(peer){
 mediaObjectUrls.forEach(url=>URL.revokeObjectURL(url));mediaObjectUrls=[];
 chatPeer=peer;$('#messages-layout').classList.add('chat-open');document.body.classList.add('chat-open');$('#chat-empty').hidden=true;$('#chat-view').style.display='flex';renderCommunityChannels(peer.group?peer.groupId:'');
 $('#chat-title').textContent=peer.displayName||tr('user');$('#chat-subtitle').textContent=peer.group?tr('group_member_count',{count:peer.members?.length||1}):(peer.handle?`@${peer.handle}`:tr('direct_chat'));
 setAvatarContent($('#chat-avatar'),peer.photoData,(peer.displayName||'P')[0].toLocaleUpperCase(window.PeraI18n?.language||'tr'));$('#chat-avatar').classList.toggle('group-avatar',Boolean(peer.group));
 $('#chat-thread').innerHTML='';$('#chat-thread').removeAttribute('data-chat-ready');
 document.querySelectorAll('[data-start-call]').forEach(button=>button.hidden=Boolean(peer.group));
 if(unsubChat){unsubChat();unsubChat=null}if(unsubCalls){unsubCalls();unsubCalls=null}
 const messageCollection=peer.group?collection(db,'groups',peer.groupId,'messages'):collection(db,'conversations',safeId(me.uid,peer.uid),'messages');
  const chatKind=peer.group?'group':'direct',chatId=peer.group?peer.groupId:safeId(me.uid,peer.uid),hiddenAt=chatHiddenAt(chatKind,chatId);
  const renderVersion=++chatRenderVersion;
  unsubChat=onSnapshot(query(messageCollection,orderBy('createdAt','desc'),limit(40)),snap=>{
   const rows=snap.docs.filter(d=>!hiddenAt||(d.data().createdAt?.toMillis?.()||0)>hiddenAt).slice().reverse().map(d=>{
    const m=d.data(),mine=m.authorId===me.uid;
     const source=m.mediaData||'',fileName=esc(m.fileName||tr('file_label')),media=m.storagePath?`<button class="${m.kind==='file'?'chat-file-load':'chat-media-load'}" type="button" data-load-chat-media data-media-kind="${esc(m.kind)}" data-media-path="${esc(m.storagePath)}" data-media-name="${fileName}">${m.kind==='file'?`📎 ${fileName}`:tr('load_media')}</button>`:m.kind==='image'?`<img class="chat-media" src="${esc(source)}" alt="${tr('sent_photo')}" data-media-name="${esc(m.fileName||tr('photo_message'))}">`:m.kind==='video'?`<video class="chat-media" src="${esc(source)}" controls playsinline></video>`:m.kind==='audio'?`<audio class="chat-audio" src="${esc(source)}" controls></audio>`:m.kind==='file'?`<a class="chat-file-download" href="${esc(source)}" download="${fileName}">📎 ${fileName} · ${tr('download_file')}</a>`:'';
    const content=m.kind?media:esc(m.text||'');
     return `<div class="chat-bubble ${mine?'mine':''}" data-message-id="${esc(d.id)}">${content}<div class="chat-time">${m.kind?tr(m.kind==='file'?'file_label':m.kind==='audio'?'audio_message':m.kind==='video'?'video_message':'photo_message'):''} ${esc(timeVal(m.createdAt))}</div>${mine?`<div class="chat-message-actions"><button type="button" data-message-delete="${esc(d.id)}" aria-label="${tr('delete_message')}" title="${tr('delete_message')}">🗑</button></div>`:''}</div>`;
   });
   if(renderVersion!==chatRenderVersion||chatPeer!==peer)return;
   renderChatThread(rows.join('')||`<p class="empty">${tr('start_chat')}</p>`);
  },()=>toast(tr(peer.group?'group_read_error':'direct_read_error')));
 if(!peer.group)watchIncomingCalls();
}
async function openChat(uid){
 if(!needLogin())return;
 if(activeCallId&&chatPeer?.uid!==uid){toast(tr('finish_call_first'));return}
 const cached=people.find(x=>x.uid===uid);let u=null;
 try{const userSnap=await getDoc(doc(db,'users',uid));if(userSnap.exists()){u={uid,...userSnap.data()};const index=people.findIndex(item=>item.uid===uid);if(index>=0)people[index]=u;else people.push(u)}}catch(error){console.warn('Profil bilgisi güncellenemedi',error)}
 u=u||cached;if(!u?.uid)return;
 try{await ensureConversation(uid)}catch(error){console.warn('Sohbet açılamadı',error);toast(tr('mutual_follow_required'));return}
 if(!$('#page-messages').classList.contains('active'))go('messages');
 showChatPane({...u,group:false});
}
function openGroupChat(groupId){if(activeCallId){toast(tr('finish_call_first'));return}const group=groupConversations.find(g=>g.id===groupId);if(!group||!group.members?.includes(me?.uid))return;if(!$('#page-messages').classList.contains('active'))go('messages');showChatPane({uid:groupId,groupId,group:true,members:group.members,displayName:group.name||tr('group_chat')})}
async function renderCommunityChannels(groupId){const root=$('#group-channel-links');if(!root)return;const version=++communityChannelsRenderVersion;if(!groupId){root.hidden=true;root.innerHTML='';return}try{const snap=await getDocs(query(collection(db,'channels'),where('communityGroupId','==',groupId),where('visibility','==','public'),limit(20)));if(version!==communityChannelsRenderVersion||chatPeer?.groupId!==groupId)return;root.innerHTML=snap.docs.map(item=>{const channel=item.data();return `<button type="button" class="group-channel-link" data-open-channel="${esc(item.id)}">📣 ${esc(channel.name||tr('channel_type_public'))}</button>`}).join('');root.hidden=!snap.docs.length}catch{if(version===communityChannelsRenderVersion){root.hidden=true;root.innerHTML=''}}}
function chatParentRef(){return chatPeer?.group?doc(db,'groups',chatPeer.groupId):doc(db,'conversations',safeId(me.uid,chatPeer.uid))}
function chatMessagesRef(){return collection(chatParentRef(),'messages')}
async function clearChatHistory(){
 const peer=chatPeer;if(!peer||peer.bot||!needLogin()||!window.confirm(tr('clear_chat_confirm')))return;
 const type=peer.group?'group':'direct',id=peer.group?peer.groupId:safeId(me.uid,peer.uid);
 hiddenChats[hiddenChatKey(type,id)]=Date.now();
 try{localStorage.setItem(hiddenChatsKey,JSON.stringify(hiddenChats))}catch(error){console.warn('Sohbet gizleme kaydedilemedi',error)}
 renderConversationList().catch(()=>{});showChatPane(peer);toast(tr('chat_cleared'));
}
async function deleteChatMessage(messageId){if(!chatPeer||!needLogin()||!window.confirm(tr('confirm_delete_message')))return;try{const ref=doc(chatMessagesRef(),messageId),snap=await getDoc(ref);if(!snap.exists()||snap.data().authorId!==me.uid)return;const data=snap.data();await deleteDoc(ref);if(data.storagePath)await deleteObject(storageRef(storage,data.storagePath)).catch(error=>console.warn('Medya dosyası temizlenemedi',error));toast(tr('message_deleted'))}catch(error){console.warn('Mesaj silinemedi',error);toast(tr('message_action_error'))}}
document.addEventListener('click',async event=>{
 const toggle=event.target.closest('#chat-actions-toggle'),menu=$('#chat-actions-menu');
 if(toggle){if(menu){menu.hidden=!menu.hidden;toggle.setAttribute('aria-expanded',String(!menu.hidden))}return}
 if(event.target.closest('[data-chat-clear]')){if(menu)menu.hidden=true;await clearChatHistory();return}
 if(!event.target.closest('#chat-actions-menu')&&menu&&!menu.hidden){menu.hidden=true;$('#chat-actions-toggle')?.setAttribute('aria-expanded','false')}
 const remove=event.target.closest('[data-message-delete]');if(remove)await deleteChatMessage(remove.dataset.messageDelete)
});
async function sendMessage(){const text=$('#message-input').value.trim();if(!text||!chatPeer||!needLogin())return;try{if(!chatPeer.group)await ensureConversation(chatPeer.uid);const payload={authorId:me.uid,text,createdAt:serverTimestamp(),...(chatPeer.group?{authorName:name(me)}:{})};await addDoc(chatMessagesRef(),payload);await setDoc(chatParentRef(),{updatedAt:serverTimestamp(),lastMessage:text.slice(0,80)},{merge:true});$('#message-input').value=''}catch(e){console.warn('Mesaj gönderilemedi',e);toast(tr(chatPeer.group?'group_send_error':'direct_send_error'))}}
const FREE_ATTACHMENT_BYTES=200*1024;
const PHOTO_ATTACHMENT_BYTES=215*1024;
const documentMimeTypes=['application/pdf','text/plain','text/csv','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation'];
function mediaKind(file){return file.type.startsWith('image/')?'image':file.type.startsWith('video/')?'video':file.type.startsWith('audio/')?'audio':documentMimeTypes.includes(file.type)?'file':''}
function safePhotoFilename(value){const safe=String(value||'pera-photo').replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,96);return /\.[a-zA-Z0-9]{1,5}$/.test(safe)?safe:(safe||'pera-photo')+'.jpg'}
function photoFileFromDataUrl(src,fileName){if(typeof src!=='string'||!src.startsWith('data:image/'))return null;const separator=src.indexOf(';base64,'),comma=src.indexOf(',');if(separator<0||comma<0)return null;const type=src.slice(5,separator);if(!['image/jpeg','image/png','image/webp','image/gif'].includes(type))return null;const binary=atob(src.slice(comma+1)),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return new File([bytes],fileName,{type})}
async function shareChatPhoto(src,fileName){if(!navigator.share){toast(tr('share_image_unsupported'));return}try{let file=photoFileFromDataUrl(src,fileName);if(!file){const blob=await(await fetch(src)).blob();file=new File([blob],fileName,{type:blob.type||'image/jpeg'})}if(navigator.canShare&&!navigator.canShare({files:[file]})){toast(tr('share_image_unsupported'));return}await navigator.share({files:[file],title:tr('photo_message')})}catch(error){if(error?.name==='AbortError')return;console.warn('Fotoğraf paylaşılamadı',error);toast(tr('share_image_error'))}}
function openMediaViewer(kind,src,fileName=''){if(!src)return;document.querySelector('.media-viewer')?.remove();const overlay=document.createElement('div');overlay.className='media-viewer';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label',tr(kind==='video'?'video_message':'photo_message'));const toolbar=document.createElement('div');toolbar.className='media-viewer__toolbar';const back=document.createElement('button');back.type='button';back.className='media-viewer__action media-viewer__back';back.setAttribute('aria-label',tr('back_to_chat'));back.title=tr('back_to_chat');back.textContent='←';const stage=document.createElement('div');stage.className='media-viewer__stage';const media=document.createElement(kind==='video'?'video':'img');media.className='media-viewer__item';media.src=src;if(kind==='video'){media.controls=true;media.playsInline=true;media.autoplay=true}else{media.alt=tr('sent_photo');media.style.touchAction='none';media.style.transformOrigin='center center';const name=safePhotoFilename(fileName||tr('photo_message'));const share=document.createElement('button');share.type='button';share.className='media-viewer__action media-viewer__share';share.setAttribute('aria-label',tr('share_image'));share.title=tr('share_image');share.textContent='↗';share.addEventListener('click',()=>shareChatPhoto(src,name));const download=document.createElement('a');download.className='media-viewer__action media-viewer__download';download.href=src;download.download=name;download.setAttribute('aria-label',tr('download_image'));download.title=tr('download_image');download.textContent='↓';toolbar.append(share,download)}let zoom=1,panX=0,panY=0;const controls=document.createElement('div');controls.className='media-viewer__zoom';const zoomOut=document.createElement('button');zoomOut.type='button';zoomOut.className='media-viewer__action';zoomOut.textContent='−';zoomOut.setAttribute('aria-label',tr('zoom_out'));zoomOut.title=tr('zoom_out');const zoomLabel=document.createElement('span');zoomLabel.className='media-viewer__zoom-label';zoomLabel.setAttribute('role','status');zoomLabel.setAttribute('aria-label',tr('zoom_level'));zoomLabel.setAttribute('aria-live','polite');zoomLabel.textContent='100%';const zoomIn=document.createElement('button');zoomIn.type='button';zoomIn.className='media-viewer__action';zoomIn.textContent='+';zoomIn.setAttribute('aria-label',tr('zoom_in'));zoomIn.title=tr('zoom_in');const zoomReset=document.createElement('button');zoomReset.type='button';zoomReset.className='media-viewer__action';zoomReset.textContent='↺';zoomReset.setAttribute('aria-label',tr('reset_zoom'));zoomReset.title=tr('reset_zoom');controls.append(zoomOut,zoomLabel,zoomIn,zoomReset);const renderZoom=()=>{media.style.transform='translate3d('+panX+'px,'+panY+'px,0) scale('+zoom+')';media.style.cursor=zoom>1?'grab':'zoom-in';zoomLabel.textContent=Math.round(zoom*100)+'%'};const setZoom=value=>{zoom=Math.max(1,Math.min(5,value));if(zoom===1){panX=0;panY=0}renderZoom()};zoomOut.addEventListener('click',()=>setZoom(zoom-.25));zoomIn.addEventListener('click',()=>setZoom(zoom+.25));zoomReset.addEventListener('click',()=>setZoom(1));if(kind==='image'){const points=new Map();let pinchDistance=0,pinchZoom=1,drag=null;const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);media.addEventListener('pointerdown',event=>{media.setPointerCapture(event.pointerId);points.set(event.pointerId,{x:event.clientX,y:event.clientY});if(points.size===2){const values=Array.from(points.values());pinchDistance=Math.max(1,distance(values[0],values[1]));pinchZoom=zoom;drag=null}else if(zoom>1)drag={id:event.pointerId,dx:event.clientX-panX,dy:event.clientY-panY}});media.addEventListener('pointermove',event=>{if(!points.has(event.pointerId))return;points.set(event.pointerId,{x:event.clientX,y:event.clientY});if(points.size>=2&&pinchDistance){const values=Array.from(points.values());setZoom(pinchZoom*distance(values[0],values[1])/pinchDistance)}else if(points.size===1&&zoom>1&&drag?.id===event.pointerId){panX=event.clientX-drag.dx;panY=event.clientY-drag.dy;renderZoom()}});const endPointer=event=>{points.delete(event.pointerId);if(points.size<2)pinchDistance=0;if(points.size===1&&zoom>1){const [id,point]=Array.from(points.entries())[0];drag={id,dx:point.x-panX,dy:point.y-panY}}else drag=null};media.addEventListener('pointerup',endPointer);media.addEventListener('pointercancel',endPointer);media.addEventListener('dblclick',()=>setZoom(zoom>1?1:2));stage.addEventListener('wheel',event=>{event.preventDefault();setZoom(zoom+(event.deltaY<0?.25:-.25))},{passive:false})}const closeViewer=()=>{media.pause?.();overlay.remove();document.removeEventListener('keydown',onKey)};const onKey=event=>{if(event.key==='Escape'||event.key==='Backspace'){closeViewer()}};back.addEventListener('click',closeViewer);overlay.addEventListener('click',event=>{if(event.target===overlay)closeViewer()});document.addEventListener('keydown',onKey);overlay.append(back,toolbar,stage);stage.append(media);if(kind==='image')overlay.append(controls);document.body.append(overlay);back.focus();if(kind==='video')media.play().catch(()=>{})}
 async function compactImage(file){if(!file.type.startsWith('image/')||file.size<=PHOTO_ATTACHMENT_BYTES)return file;let bmp;try{bmp=await createImageBitmap(file);const canvas=document.createElement('canvas'),scales=[1,.85,.7,.55,.4],qualities=[.92,.84,.76,.68,.6,.52],candidates=scales.flatMap(scale=>qualities.map(quality=>({scale,quality,score:scale*scale*quality*quality}))).sort((a,b)=>b.score-a.score);let drawnScale=0;for(const {scale,quality} of candidates){if(scale!==drawnScale){canvas.width=Math.max(1,Math.round(bmp.width*scale));canvas.height=Math.max(1,Math.round(bmp.height*scale));const context=canvas.getContext('2d');context.clearRect(0,0,canvas.width,canvas.height);context.drawImage(bmp,0,0,canvas.width,canvas.height);drawnScale=scale}const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));if(blob&&blob.size<=PHOTO_ATTACHMENT_BYTES)return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.webp',{type:'image/webp'})}}catch(error){console.warn('Fotoğraf sıkıştırılamadı',error)}finally{bmp?.close()}return file}
async function loadChatMedia(button){if(button.disabled)return;button.disabled=true;const kind=button.dataset.mediaKind,path=button.dataset.mediaPath;try{const blob=await getBlob(storageRef(storage,path),50*1024*1024);if(!button.isConnected)return;const url=URL.createObjectURL(blob);mediaObjectUrls.push(url);if(kind==='file'){const link=document.createElement('a');link.className='chat-file-download';link.href=url;link.download=button.dataset.mediaName||tr('file_label');link.textContent=`📎 ${link.download} · ${tr('download_file')}`;button.replaceWith(link);return}const element=document.createElement(kind==='image'?'img':kind==='video'?'video':'audio');element.className=kind==='audio'?'chat-audio':'chat-media';element.src=url;if(kind==='image')element.alt=tr('sent_photo');else{element.controls=true;if(kind==='video')element.playsInline=true}button.replaceWith(element);if(kind==='image'||kind==='video')openMediaViewer(kind,url,button.dataset.mediaName)}catch(error){console.warn('Sohbet medyası indirilemedi',error);if(button.isConnected){button.disabled=false;button.textContent=tr('load_media_error')}}}
async function sendAttachment(file){
 if(!file||!chatPeer||!needLogin())return;
 const kind=mediaKind(file),allowedMedia=['image/jpeg','image/png','image/webp','video/mp4','video/webm','audio/webm','audio/ogg','audio/mpeg','audio/mp4'];
 if(!kind||(!allowedMedia.includes(file.type)&&!documentMimeTypes.includes(file.type)))return toast(tr('unsupported_file'));
 const maxAttachmentBytes=kind==='image'?PHOTO_ATTACHMENT_BYTES:FREE_ATTACHMENT_BYTES;if(file.size>maxAttachmentBytes)return toast(tr(kind==='image'?'photo_too_large':kind==='video'?'video_too_large':kind==='audio'?'audio_too_large':'file_too_large'));
 
 try{
  if(!chatPeer.group)await ensureConversation(chatPeer.uid);
  const mediaData=await fileToDataUrl(file);
  if(mediaData.length>300000)return toast(tr(kind==='image'?'photo_too_large':kind==='video'?'video_too_large':kind==='audio'?'audio_too_large':'file_too_large'));
  await addDoc(chatMessagesRef(),{authorId:me.uid,text:'',kind,mediaData,mimeType:file.type,fileName:file.name.slice(0,80),createdAt:serverTimestamp(),...(chatPeer.group?{authorName:name(me)}:{})});
  await setDoc(chatParentRef(),{updatedAt:serverTimestamp(),lastMessage:kind==='file'?`${tr('file_label')}: ${file.name.slice(0,60)}`:kind==='audio'?tr('audio_message'):kind==='video'?tr('video_message'):tr('photo_message')},{merge:true});
  toast(tr('file_sent'));
 }catch(e){console.error('Medya mesajı hatası',e);toast(tr('media_upload_error'))}
}
function fileToDataUrl(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(reader.error||new Error('File read failed'));reader.readAsDataURL(file)})}
async function toggleRecording(){if(recorder?.state==='recording'){recorder.stop();return}if(!chatPeer||!needLogin())return;if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return toast('Bu tarayıcı ses kaydını desteklemiyor.');try{recordingStream=await navigator.mediaDevices.getUserMedia({audio:true});audioParts=[];try{recorder=new MediaRecorder(recordingStream,{audioBitsPerSecond:16000})}catch{recorder=new MediaRecorder(recordingStream)}recorder.ondataavailable=e=>{if(e.data.size)audioParts.push(e.data)};recorder.onstop=()=>{clearTimeout(recordingTimer);recordingStream?.getTracks().forEach(t=>t.stop());recordingStream=null;$('#recording-state').textContent='';$('#record-audio').textContent='🎙 Ses kaydet';if(audioParts.length){const actualType=(recorder.mimeType||'audio/webm').split(';')[0],safeType=['audio/webm','audio/ogg','audio/mpeg','audio/mp4'].includes(actualType)?actualType:'audio/webm',blob=new Blob(audioParts,{type:actualType});sendAttachment(new File([blob],'ses-kaydi',{type:safeType}))}};recorder.start();$('#record-audio').textContent='■ Kaydı bitir';$('#recording-state').textContent='Kaydediliyor (en fazla 1 dk)…';recordingTimer=setTimeout(()=>{if(recorder?.state==='recording'){toast('Kayıt 1 dakikada durduruldu.');recorder.stop()}},60000)}catch{toast('Mikrofon izni verilmedi veya kullanılamıyor.')}}
$('#choose-media')?.addEventListener('click',()=>$('#media-input')?.click());$('#media-input')?.addEventListener('change',async e=>{const file=e.target.files?.[0];if(file)await sendAttachment(await compactImage(file));e.target.value=''});$('#choose-file')?.addEventListener('click',()=>$('#file-input')?.click());$('#file-input')?.addEventListener('change',async e=>{const file=e.target.files?.[0];if(file)await sendAttachment(file);e.target.value=''});$('#record-audio')?.addEventListener('click',toggleRecording);
 $('#chat-thread')?.addEventListener('click',event=>{const media=event.target.closest('.chat-media');if(!media)return;const kind=media.tagName==='VIDEO'?'video':media.tagName==='IMG'?'image':'';if(kind)openMediaViewer(kind,media.currentSrc||media.src,media.dataset.mediaName)});
function currentCallRef(){return chatPeer&&me&&!chatPeer.group&&activeCallId?doc(db,'conversations',safeId(me.uid,chatPeer.uid),'calls',activeCallId):null}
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
}async function acceptCall(){const ref=incomingCallRef;if(!ref||!chatPeer)return;try{const snap=await getDoc(ref);if(!snap.exists()||snap.data().status!=='ringing')return cleanupCall();const data=snap.data(),stream=await navigator.mediaDevices.getUserMedia({audio:true,video:data.kind==='video'});bindPeerConnection(data.kind,ref,'callee',stream);await callPc.setRemoteDescription(new RTCSessionDescription(data.offer));await flushRemoteCandidates();const answer=await callPc.createAnswer();await callPc.setLocalDescription(answer);await updateDoc(ref,{answer:{type:callPc.localDescription.type,sdp:callPc.localDescription.sdp},status:'active'});setCallUi({status:'Bağlandı',panel:true,connected:true,kind:data.kind})}catch(error){console.error('Arama yanıtlanamadı',error);toast('Arama açılamadı. Mikrofon/kamera iznini ve bağlantıyı kontrol et.');await endCall()}}
async function endCall(){const ref=currentCallRef();if(ref)try{await updateDoc(ref,{status:'ended',updatedAt:serverTimestamp(),offer:deleteField(),answer:deleteField()})}catch(error){console.warn('Arama kapatılamadı',error)}cleanupCall()}
function watchIncomingCalls(){
 if(unsubCalls){unsubCalls();unsubCalls=null}
 if(!chatPeer||!me)return;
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
 const preview=e.target.closest('img.chat-media,video.chat-media,img.channel-post-media');if(preview){e.preventDefault();if(preview.tagName==='VIDEO')preview.pause();openMediaViewer(preview.tagName==='VIDEO'?'video':'image',preview.currentSrc||preview.src,preview.dataset.mediaName);return}
 const loadMedia=e.target.closest('[data-load-chat-media]');if(loadMedia){await loadChatMedia(loadMedia);return}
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
 if(e.target.closest('#new-message')){if(!people.length)await loadPeople();$('#discover-people').innerHTML=people.map(u=>personRow(u,true)).join('')||`<p class="empty">${tr('no_people')}</p>`;go('search');return}
 if(e.target.closest('#new-group')||e.target.closest('#contacts-new-group')){if(!people.length)await loadPeople();await renderGroupCandidates();$('#create-group-modal').classList.add('open');return}
 
 
 if(e.target.closest('#publish-channel-post')){await publishChannelPost();return}
 const openChannelButton=e.target.closest('[data-open-channel]');if(openChannelButton){await openChannel(openChannelButton.dataset.openChannel);return}
 
 if(e.target.closest('[data-profile-logout]')){try{await signOut(auth)}catch(error){console.warn('Oturum kapatılamadı',error);toast(tr('sign_out_error'))}return}
 const settingsButton=e.target.closest('[data-settings-category]');if(settingsButton){openSettingsCategory(settingsButton.dataset.settingsCategory);return}
 if(e.target.closest('#save-account')){await saveAccountSettings();return}
 if(e.target.closest('[data-delete-account]')){await deleteAccount();return}
 const saveSettings=e.target.closest('[data-save-settings]');if(saveSettings){saveSettingsCategory(saveSettings.dataset.saveSettings);return}
 if(e.target.closest('#add-folder')){await addChatFolder();return}
 const removeFolder=e.target.closest('[data-remove-folder]');if(removeFolder){const settings=readAppSettings();settings.folders.splice(Number(removeFolder.dataset.removeFolder),1);persistAppSettings(settings);openSettingsCategory('folders');return}
 if(e.target.closest('#sign-out-device')){await signOut(auth);$('#settings-modal').classList.remove('open');return}
 if(e.target.closest('#create-group')){await createGroup();return}
 const acceptInvite=e.target.closest('[data-accept-group-invite]');if(acceptInvite){await respondToGroupInvite(acceptInvite.dataset.acceptGroupInvite,true);return}
 const declineInvite=e.target.closest('[data-decline-group-invite]');if(declineInvite){await respondToGroupInvite(declineInvite.dataset.declineGroupInvite,false);return}
 const groupButton=e.target.closest('[data-open-group]');if(groupButton){openGroupChat(groupButton.dataset.groupId);return}
 if(e.target.closest('[data-open-chat]')){await openChat(e.target.closest('[data-user]').dataset.user);return}
 if(e.target.closest('#send-message')){await sendMessage();return}
  if(e.target.closest('#back-to-conversations')){if(activeCallId){toast(tr('finish_call_first'));return}mediaObjectUrls.forEach(url=>URL.revokeObjectURL(url));mediaObjectUrls=[];$('#chat-view').style.display='none';$('#messages-layout').classList.remove('chat-open');document.body.classList.remove('chat-open');$('#chat-empty').hidden=false;if(unsubChat){unsubChat();unsubChat=null}if(unsubCalls){unsubCalls();unsubCalls=null}return}
 const action=e.target.closest('[data-safety]');if(action){await safetyAction(action.dataset.safety,action.dataset.kind);return}
});
$('#search-input')?.addEventListener('input',e=>loadPeople(e.target.value));$('#message-input')?.addEventListener('keydown',e=>{if(e.key==='Enter')sendMessage()});
document.querySelectorAll('input[name="channel-type"]').forEach(radio=>radio.addEventListener('change',()=>{const publicChannel=document.querySelector('input[name="channel-type"]:checked')?.value==='public';$('#public-channel-settings').hidden=!publicChannel;$('#private-channel-note').hidden=publicChannel}));
$('#channel-slug-input')?.addEventListener('input',e=>{channelSlugEdited=true;e.target.value=e.target.value.toLowerCase().replace(/[^a-z0-9_]/g,'');updateChannelLinkPreview()});
initStoryModal();
onAuthStateChanged(auth,async user=>{if(!user&&activeCallId)await endCall();stopConversationStreams();conversationRenderVersion++;if(unsubChat){unsubChat();unsubChat=null}if(unsubCalls){unsubCalls();unsubCalls=null}if(!user){$('#chat-view').style.display='none';$('#messages-layout').classList.remove('chat-open');document.body.classList.remove('chat-open');$('#chat-empty').hidden=false}me=user;if(user){const handle=(user.displayName||'pera').toLocaleLowerCase('tr').replace(/[^a-z0-9._]/g,'').slice(0,24)||'pera';try{await setDoc(doc(db,'users',user.uid),{displayName:user.displayName||'Pera kullanıcısı',handle,updatedAt:serverTimestamp()},{merge:true})}catch{}await loadPeople($('#search-input')?.value||'');await loadStories();await loadConversations();await renderActivity();await renderProfile()}else{people=[];directConversations=[];groupConversations=[];groupInvitations=[];chatPeer=null;renderStories();$('#discover-people').innerHTML='';$('#conversations').innerHTML=`<p class="empty">${tr('login_needed')}</p>`;$('#group-invitations').innerHTML='';renderActivity();renderProfile()}});
onAuthStateChanged(auth,user=>{resetChannelDraft();if(!user){stopChannelStreams();channels=[];publicChannels=[];ownedChannels=[];memberChannels=[];renderChannels();return}watchChannels();const params=new URL(location.href).searchParams,channelId=params.get('channel'),inviteToken=params.get('invite')||'';if(channelId)setTimeout(()=>openChannel(channelId,inviteToken),500)});
applyAppSettings();





