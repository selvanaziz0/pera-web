import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  onAuthStateChanged, signOut, updateProfile
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getFirestore, collection, query, orderBy, onSnapshot, addDoc,
  serverTimestamp, doc, setDoc, deleteDoc, getDocs
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyC43u_aulch4eJ4rNLtR1MhYfWrqxtbPIo',
  authDomain: 'pera-web-f5b2b.firebaseapp.com',
  databaseURL: 'https://pera-web-f5b2b-default-rtdb.firebaseio.com',
  projectId: 'pera-web-f5b2b',
  storageBucket: 'pera-web-f5b2b.firebasestorage.app',
  messagingSenderId: '435357846561',
  appId: '1:435357846561:web:6b6cbbe6e86967625aa760',
  measurementId: 'G-X3RFZR29T0'
};

const app = getApps()[0] || initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const people = [
  { name: 'deniz.yilmaz', initial: 'D', place: 'İzmir, Türkiye', color: '#de9d7e' },
  { name: 'selin.k', initial: 'S', place: 'Kapadokya', color: '#788bc5' },
  { name: 'mert.oz', initial: 'M', place: 'İstanbul', color: '#67917d' },
  { name: 'aylin', initial: 'A', place: 'Ankara', color: '#c27f9a' },
  { name: 'can.g', initial: 'C', place: 'Bursa', color: '#c69754' }
];
const palettes = [
  ['#f1b18a', '#6f7fa4', '☼'], ['#d9856d', '#70516c', '✦'],
  ['#91b5a7', '#536c81', '☁'], ['#c4809a', '#7b639d', '✿'],
  ['#e2b66d', '#5e8591', '☀']
];
let posts = [];
let currentUser = null;
let chosenPalette = 0;
let feedUnsubscribe = null;
let likeUnsubscribes = [];
let authMode = 'login';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const displayName = user => user?.displayName || user?.email?.split('@')[0] || 'Pera kullanıcısı';
const initials = name => (name.trim()[0] || 'P').toLocaleUpperCase('tr');

function toast(message) {
  const node = document.querySelector('#toast');
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => node.classList.remove('show'), 2800);
}

function go(page) {
  document.querySelectorAll('.screen').forEach(node => node.classList.toggle('active', node.id === `page-${page}`));
  document.querySelectorAll('[data-page]').forEach(node => node.classList.toggle('active', node.dataset.page === page));
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (page === 'search') renderDiscover(document.querySelector('#search-input').value);
  if (page === 'profile') renderProfile();
}
window.go = go;
window.toast = toast;

function artStyle(palette) {
  const colors = palettes[(Number(palette) || 0) % palettes.length];
  return `background:linear-gradient(140deg,${colors[0]},${colors[1]})`;
}

function formatTime(timestamp) {
  const date = timestamp?.toDate?.();
  if (!date) return 'Az önce';
  const elapsed = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(elapsed / 60000);
  if (minutes < 1) return 'Az önce';
  if (minutes < 60) return `${minutes} dakika önce`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} saat önce`;
  return `${Math.floor(hours / 24)} gün önce`;
}

function renderStories() {
  const storyPeople = [{ name: 'Hikâyen', initial: '+', color: '#f57962' }, ...people];
  document.querySelector('#stories').innerHTML = storyPeople.map((person, index) => `
    <button class="story" data-story="${esc(person.name)}" data-color="${person.color}">
      <div class="story-ring"><div class="avatar" style="background:${person.color}">${index ? esc(person.initial) : '<span class="addmark">+</span>'}</div></div>
      ${esc(person.name)}
    </button>`).join('');
}

function postCard(post) {
  const colors = palettes[(Number(post.palette) || 0) % palettes.length];
  return `<article class="post" data-id="${esc(post.id)}">
    <div class="post-head"><div class="avatar" style="background:${esc(post.color || '#776b9c')}">${esc(post.initial || initials(post.user))}</div>
      <div><div class="author">${esc(post.user)}</div><div class="place">${esc(post.place || 'Pera')}</div></div>
      ${currentUser?.uid === post.authorId ? '<button class="more" data-delete aria-label="Gönderiyi sil" title="Gönderiyi sil">···</button>' : `<div class="safety-actions"><button data-safety="${esc(post.authorId)}" data-kind="report">Bildir</button><button data-safety="${esc(post.authorId)}" data-kind="block">Engelle</button></div>`}
    </div>
    <div class="art" style="${artStyle(post.palette)}"><span class="symbol">${colors[2]}</span><span class="art-tag">PERA · ANILAR</span></div>
    <div class="post-actions"><button data-like aria-label="Beğen">♡</button><button data-comment aria-label="Yorumlar">◯</button>
      <button aria-label="Paylaş" data-share>➤</button><button class="save" data-save aria-label="Kaydet">▱</button></div>
    <div class="post-body"><div class="likes" data-like-count>0 beğenme</div>
      <div class="caption"><strong>${esc(post.user)}</strong>${esc(post.caption)}</div>
      <button class="comment-toggle" data-comment>Yorumları gör</button><span class="time">${esc(formatTime(post.createdAt))}</span>
    </div>
    <div class="comments"><div class="comment-list"></div><input placeholder="Yorum ekle..." maxlength="160" data-comment-input></div>
  </article>`;
}

function stopLikeListeners() {
  likeUnsubscribes.forEach(unsubscribe => unsubscribe());
  likeUnsubscribes = [];
}

function listenForLikes(post) {
  const likesRef = collection(db, 'posts', post.id, 'likes');
  const unsubscribe = onSnapshot(likesRef, snapshot => {
    const card = document.querySelector(`.post[data-id="${CSS.escape(post.id)}"]`);
    if (!card) return;
    const liked = !!currentUser && snapshot.docs.some(item => item.id === currentUser.uid);
    card.querySelector('[data-like-count]').textContent = `${snapshot.size.toLocaleString('tr-TR')} beğenme`;
    const button = card.querySelector('[data-like]');
    button.textContent = liked ? '♥' : '♡';
    button.style.color = liked ? 'var(--coral)' : '';
  }, error => console.warn('Beğeniler yüklenemedi:', error));
  likeUnsubscribes.push(unsubscribe);
}

function renderFeed() {
  window.peraPosts = posts;
  stopLikeListeners();
  const feed = document.querySelector('#feed');
  if (!currentUser) {
    feed.innerHTML = '<div class="empty">Gönderileri görmek ve paylaşım yapmak için giriş yap.<br><button class="primary" data-login style="margin-top:12px">Giriş yap / Hesap oluştur</button></div>';
  } else if (!posts.length) {
    feed.innerHTML = '<p class="empty">Henüz gönderi yok. İlk anını paylaş!</p>';
  } else {
    feed.innerHTML = posts.map(postCard).join('');
    posts.forEach(listenForLikes);
  }
  renderDiscover(document.querySelector('#search-input').value);
  renderActivity();
  renderProfile();
}

function renderSuggestions() {
  document.querySelector('#suggestions').innerHTML = people.slice(1, 4).map(person => `
    <div class="suggestion"><div class="avatar" style="background:${person.color}">${person.initial}</div>
    <div class="who"><div class="author">${person.name}</div><div class="subtle">Örnek hesap</div></div>
    <button class="follow" data-follow="${person.name}">Takip et</button></div>`).join('');
}

function renderDiscover(search = '') {
  const results = posts.filter(post => !search || `${post.user} ${post.caption} ${post.place || ''}`.toLocaleLowerCase('tr').includes(search.toLocaleLowerCase('tr')));
  const target = document.querySelector('#discover');
  target.innerHTML = results.map(post => `<div class="art discover-tile" style="${artStyle(post.palette)}" title="${esc(post.caption)}"><span class="symbol">${palettes[post.palette % palettes.length][2]}</span></div>`).join('') || '<p class="empty">Gönderileri görmek için giriş yap veya aramanı değiştir.</p>';
}

function renderActivity() {
  const target = document.querySelector('#notices');
  if (!currentUser) {
    target.innerHTML = '<p class="empty">Bildirimleri görmek için giriş yap.</p>';
    return;
  }
  target.innerHTML = '<p class="empty">Yeni bildirimlerin burada görünecek.</p>';
}

function renderProfile() {
  const target = document.querySelector('#profile-content');
  if (!target) return;
  if (!currentUser) {
    target.innerHTML = '<h1 class="screen-title">Profilim</h1><p class="screen-intro">Profilini görmek için giriş yap.</p><button class="primary" data-login>Giriş yap</button>';
    return;
  }
  const name = displayName(currentUser);
  const mine = posts.filter(post => post.authorId === currentUser.uid);
  target.innerHTML = `<div class="profile-head"><div class="avatar" style="background:#776b9c">${esc(initials(name))}</div><div><h1 class="screen-title">${esc(name)}</h1><div class="stats"><span><b>${mine.length}</b> gönderi</span></div><div class="subtle">${esc(currentUser.email)}</div></div></div><p class="screen-intro">Pera'daki küçük köşen ✨</p><div class="profile-grid">${mine.map(post => `<div class="art" style="${artStyle(post.palette)}"><span class="symbol">${palettes[post.palette % palettes.length][2]}</span></div>`).join('')}</div>`;
}

function updateAuthUi() {
  const button = document.querySelector('#auth-button');
  const name = currentUser ? displayName(currentUser) : 'Misafir';
  button.textContent = currentUser ? initials(name) : '↪';
  button.title = currentUser ? 'Çıkış yap' : 'Giriş yap';
  document.querySelector('#rail-name').textContent = name;
  document.querySelector('#rail-subtitle').textContent = currentUser ? currentUser.email : 'Giriş yapınca profilin burada';
  document.querySelector('#rail-avatar').textContent = currentUser ? initials(name) : '?';
  document.querySelector('#rail-auth').textContent = currentUser ? 'Çıkış' : 'Giriş yap';
}

function openAuth(mode = 'login') {
  if (currentUser) {
    signOut(auth).catch(() => toast('Çıkış yapılamadı. Tekrar dene.'));
    return;
  }
  setAuthMode(mode);
  document.querySelector('#auth-modal').classList.add('open');
}

function setAuthMode(mode) {
  authMode = mode;
  const create = mode === 'signup';
  document.querySelector('#auth-title').textContent = create ? 'Pera’da hesap oluştur' : 'Pera’ya giriş yap';
  document.querySelector('#auth-name').style.display = create ? 'block' : 'none';
  document.querySelector('#auth-name').required = create;
  document.querySelector('#auth-password').autocomplete = create ? 'new-password' : 'current-password';
  document.querySelector('#auth-submit').textContent = create ? 'Hesap oluştur' : 'Giriş yap';
  document.querySelector('#auth-switch-text').innerHTML = create
    ? 'Zaten hesabın var mı? <button class="comment-toggle" id="auth-switch" type="button"><b>Giriş yap</b></button>'
    : 'Hesabın yok mu? <button class="comment-toggle" id="auth-switch" type="button"><b>Hesap oluştur</b></button>';
}

function openCreate() {
  if (!currentUser) {
    openAuth('login');
    toast('Paylaşım yapmak için önce giriş yap.');
    return;
  }
  document.querySelector('#create-modal').classList.add('open');
  setTimeout(() => document.querySelector('#caption-input').focus(), 60);
}

async function showComments(postId, card) {
  const list = card.querySelector('.comment-list');
  list.innerHTML = '<p class="subtle">Yorumlar yükleniyor…</p>';
  try {
    const snapshot = await getDocs(query(collection(db, 'posts', postId, 'comments'), orderBy('createdAt', 'asc')));
    list.innerHTML = snapshot.docs.map(item => {
      const comment = item.data();
      return `<p><b>${esc(comment.authorName)}</b> ${esc(comment.text)}</p>`;
    }).join('') || '<p class="subtle">İlk yorumu sen yaz.</p>';
  } catch (error) {
    list.innerHTML = '<p class="subtle">Yorumlar yüklenemedi.</p>';
    console.error(error);
  }
}

function friendlyError(error) {
  const messages = {
    'auth/email-already-in-use': 'Bu e-posta ile bir hesap zaten var.',
    'auth/invalid-email': 'E-posta adresini kontrol et.',
    'auth/weak-password': 'Daha güçlü bir şifre seç (en az 6 karakter).',
    'auth/invalid-credential': 'E-posta veya şifre doğru değil.',
    'auth/too-many-requests': 'Çok fazla deneme yapıldı. Biraz sonra tekrar dene.',
    'permission-denied': 'Firestore kuralları henüz yayımlanmamış veya erişimi engelliyor.'
  };
  return messages[error.code] || 'Bir sorun oluştu. İnternet bağlantını ve Firebase ayarlarını kontrol et.';
}

renderStories();
renderSuggestions();
document.querySelector('#swatches').innerHTML = palettes.map((palette, index) => `<button class="swatch ${index === 0 ? 'selected' : ''}" style="background:linear-gradient(135deg,${palette[0]},${palette[1]})" data-swatch="${index}" aria-label="Renk seç ${index + 1}"></button>`).join('');

onAuthStateChanged(auth, user => {
  currentUser = user;
  updateAuthUi();
  if (feedUnsubscribe) feedUnsubscribe();
  if (!user) {
    posts = [];
    renderFeed();
    return;
  }
  feedUnsubscribe = onSnapshot(query(collection(db, 'posts'), orderBy('createdAt', 'desc')), snapshot => {
    posts = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    renderFeed();
  }, error => {
    console.error(error);
    document.querySelector('#feed').innerHTML = `<p class="empty">${esc(friendlyError(error))}</p>`;
  });
});

document.addEventListener('click', async event => {
  const nav = event.target.closest('[data-page]');
  if (nav) { go(nav.dataset.page); return; }
  if (event.target.closest('[data-action="create"]')) { openCreate(); return; }
  if (event.target.closest('[data-login]')) { openAuth('login'); return; }
  if (event.target.closest('#auth-button, #rail-auth')) { openAuth(); return; }
  if (event.target.closest('#auth-switch')) { setAuthMode(authMode === 'login' ? 'signup' : 'login'); return; }
  if (event.target.closest('[data-close]')) { event.target.closest('.modal-backdrop').classList.remove('open'); return; }
  if (event.target.classList.contains('modal-backdrop')) { event.target.classList.remove('open'); return; }
  const story = event.target.closest('[data-story]');
  if (story) {
    if (story.dataset.story === 'Hikâyen') { openCreate(); return; }
    document.querySelector('#story-title').textContent = story.dataset.story;
    document.querySelector('#story-art').style.background = `linear-gradient(145deg,${story.dataset.color},#6c587e)`;
    document.querySelector('#story-modal').classList.add('open');
    return;
  }
  if (event.target.closest('[data-swatch]')) {
    const swatch = event.target.closest('[data-swatch]');
    chosenPalette = Number(swatch.dataset.swatch);
    document.querySelectorAll('.swatch').forEach(node => node.classList.toggle('selected', node === swatch));
    return;
  }
  const card = event.target.closest('.post');
  if (!card) return;
  const postId = card.dataset.id;
  try {
    if (event.target.closest('[data-like]')) {
      if (!currentUser) { openAuth(); return; }
      const likeRef = doc(db, 'posts', postId, 'likes', currentUser.uid);
      const snapshot = await getDocs(query(collection(db, 'posts', postId, 'likes')));
      const alreadyLiked = snapshot.docs.some(item => item.id === currentUser.uid);
      if (alreadyLiked) await deleteDoc(likeRef);
      else await setDoc(likeRef, { authorId: currentUser.uid, createdAt: serverTimestamp() });
    } else if (event.target.closest('[data-comment]')) {
      if (!currentUser) { openAuth(); return; }
      const section = card.querySelector('.comments');
      section.classList.toggle('show');
      if (section.classList.contains('show')) {
        await showComments(postId, card);
        section.querySelector('input').focus();
      }
    } else if (event.target.closest('[data-save]')) {
      toast('Kaydetme özelliğini sonraki adımda bağlayacağız.');
    } else if (event.target.closest('[data-share]')) {
      toast('Paylaşım bağlantısı sonraki adımda eklenecek.');
    } else if (event.target.closest('[data-delete]')) {
      if (confirm('Bu gönderiyi silmek istiyor musun?')) await deleteDoc(doc(db, 'posts', postId));
    }
  } catch (error) {
    toast(friendlyError(error));
    console.error(error);
  }
});

document.querySelector('#auth-form').addEventListener('submit', async event => {
  event.preventDefault();
  const email = document.querySelector('#auth-email').value.trim();
  const password = document.querySelector('#auth-password').value;
  const name = document.querySelector('#auth-name').value.trim();
  const submit = document.querySelector('#auth-submit');
  submit.disabled = true;
  try {
    if (authMode === 'signup') {
      if (!name) throw new Error('Adını yaz.');
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(credential.user, { displayName: name });
      currentUser = credential.user;
      updateAuthUi();
      toast('Hesabın oluşturuldu. Pera’ya hoş geldin!');
    } else {
      await signInWithEmailAndPassword(auth, email, password);
      toast('Giriş yaptın.');
    }
    document.querySelector('#auth-modal').classList.remove('open');
    document.querySelector('#auth-form').reset();
    setAuthMode('login');
  } catch (error) {
    toast(error.message && !error.code ? error.message : friendlyError(error));
  } finally {
    submit.disabled = false;
  }
});

document.querySelector('#publish').addEventListener('click', async () => {
  const caption = document.querySelector('#caption-input').value.trim();
  if (!currentUser) { openAuth(); return; }
  if (!caption) { toast('Paylaşımına bir açıklama ekle.'); return; }
  const name = displayName(currentUser);
  try {
    await addDoc(collection(db, 'posts'), {
      authorId: currentUser.uid,
      user: name,
      initial: initials(name),
      place: 'Pera',
      caption,
      palette: chosenPalette,
      createdAt: serverTimestamp()
    });
    document.querySelector('#caption-input').value = '';
    document.querySelector('#create-modal').classList.remove('open');
    go('home');
    toast('Anın paylaşıldı!');
  } catch (error) {
    toast(friendlyError(error));
    console.error(error);
  }
});

document.querySelector('#feed').addEventListener('keydown', async event => {
  if (event.key !== 'Enter' || !event.target.matches('[data-comment-input]')) return;
  event.preventDefault();
  const text = event.target.value.trim();
  const card = event.target.closest('.post');
  if (!text || !currentUser || !card) return;
  try {
    await addDoc(collection(db, 'posts', card.dataset.id, 'comments'), {
      authorId: currentUser.uid,
      authorName: displayName(currentUser),
      text,
      createdAt: serverTimestamp()
    });
    event.target.value = '';
    await showComments(card.dataset.id, card);
  } catch (error) {
    toast(friendlyError(error));
  }
});

document.querySelector('#search-input').addEventListener('input', event => renderDiscover(event.target.value));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') document.querySelectorAll('.modal-backdrop.open').forEach(modal => modal.classList.remove('open'));
});

import('./social.js?v=3');



