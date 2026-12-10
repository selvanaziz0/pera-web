// Keep the sign-in dialog reachable even if Firebase's remote module imports fail.
(() => {
  let accepted = false;
  const text = {
    tr: { needed: 'Devam etmek için metinleri okuyup Onayla’ya bas.', done: 'Onaylandı.', unavailable: 'Giriş servisi yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.' },
    en: { needed: 'Read the information and press Accept to continue.', done: 'Accepted.', unavailable: 'The sign-in service could not load. Check your connection and reload the page.' },
    ar: { needed: 'اقرأ المعلومات واضغط موافق للمتابعة.', done: 'تمت الموافقة.', unavailable: 'تعذر تحميل خدمة تسجيل الدخول. تحقق من الاتصال ثم أعد تحميل الصفحة.' }
  };
  const languageText = () => text[document.documentElement.lang] || text.tr;
  const showFallbackAuth = () => document.querySelector('#auth-modal')?.classList.add('open');

  document.addEventListener('click', event => {
    if (window.PeraAuthModuleReady) return;
    const authTrigger = event.target.closest('[data-auth-button], [data-login]');
    if (authTrigger) { showFallbackAuth(); return; }
    const legalButton = event.target.closest('[data-legal]');
    if (legalButton) {
      import('./legal.js?v=1').then(({ getLegalDocument }) => {
        const language = document.documentElement.lang;
        const documentText = getLegalDocument(legalButton.dataset.legal, language);
        document.querySelector('#legal-title').textContent = documentText.title;
        document.querySelector('#legal-content').innerHTML = documentText.body;
        document.querySelector('#legal-modal').classList.add('open');
      }).catch(() => {});
      return;
    }
    if (event.target.closest('[data-close]') || event.target.classList.contains('modal-backdrop')) {
      event.target.closest('.modal-backdrop')?.classList.remove('open');
    }
  });

  document.addEventListener('change', event => {
    if (window.PeraAuthModuleReady || event.target.id !== 'privacy-checkbox') return;
    accepted = false;
    document.querySelector('#privacy-accept').disabled = !event.target.checked;
    document.querySelector('#auth-submit').disabled = true;
    document.querySelector('#consent-status').textContent = languageText().needed;
  });
  document.addEventListener('click', event => {
    if (window.PeraAuthModuleReady || !event.target.closest('#privacy-accept')) return;
    if (!document.querySelector('#privacy-checkbox').checked) return;
    accepted = true;
    document.querySelector('#privacy-accept').disabled = true;
    document.querySelector('#auth-submit').disabled = false;
    document.querySelector('#consent-status').textContent = languageText().done;
  });
  document.addEventListener('submit', event => {
    if (window.PeraAuthModuleReady || event.target.id !== 'auth-form') return;
    event.preventDefault();
    const error = document.querySelector('#auth-error');
    error.textContent = accepted ? languageText().unavailable : languageText().needed;
    error.hidden = false;
  });
})();
