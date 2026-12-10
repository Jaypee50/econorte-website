(() => {
  'use strict';

  const DATA = window.ECO_NORTE_DATA;
  window.__ECO_NORTE_BUILD__ = 'v16';
  console.info('Eco Norte website v16 loaded');
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const asset = (name) => `assets/images/${name}`;
  const escapeHTML = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  // Site navigation: the hamburger toggle controls the dropdown at every screen size.
  const menuToggle = $('#menuToggle');
  const mainNav = $('#mainNav');
  const setMenuOpen = (open) => {
    mainNav.classList.toggle('is-open', open);
    menuToggle.classList.toggle('is-open', open);
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };

  menuToggle.addEventListener('click', () => {
    setMenuOpen(menuToggle.getAttribute('aria-expanded') !== 'true');
  });

  $$('.main-nav a').forEach((link) => link.addEventListener('click', () => setMenuOpen(false)));

  document.addEventListener('click', (event) => {
    if (!menuToggle.contains(event.target) && !mainNav.contains(event.target)) setMenuOpen(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
      setMenuOpen(false);
      menuToggle.focus();
    }
  });

  const navLinks = $$('.nav-link');
  if ('IntersectionObserver' in window) {
    const sectionObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          navLinks.forEach((link) => link.classList.toggle('active', link.getAttribute('href') === `#${entry.target.id}`));
        }
      });
    }, { rootMargin: '-35% 0px -55% 0px' });
    ['home', 'profile', 'municipalities', 'records', 'quiz', 'emerging', 'resources'].forEach((id) => {
      const section = document.getElementById(id);
      if (section) sectionObserver.observe(section);
    });
  }

  // Municipality slideshow
  let currentSlide = 0;
  let slideshowTimer = null;
  const slideImage = $('#municipalityImage');
  const slideName = $('#municipalityName');
  const slideLocation = $('#municipalityLocation');
  const slideCount = $('#municipalityCount');
  const slideProgress = $('#slideProgress');
  const slideDots = $('#slideDots');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function renderSlide(index) {
    currentSlide = (index + DATA.municipalities.length) % DATA.municipalities.length;
    const place = DATA.municipalities[currentSlide];
    slideImage.classList.add('is-changing');
    window.setTimeout(() => {
      slideImage.src = asset(place.image);
      slideImage.alt = `${place.name}, Camarines Norte`;
      slideName.textContent = place.name;
      slideLocation.textContent = place.note;
      slideCount.innerHTML = `${String(currentSlide + 1).padStart(2, '0')} <span>/ 12</span>`;
      slideProgress.style.width = `${((currentSlide + 1) / DATA.municipalities.length) * 100}%`;
      $$('.slide-dot', slideDots).forEach((dot, i) => {
        dot.classList.toggle('active', i === currentSlide);
        dot.setAttribute('aria-current', i === currentSlide ? 'true' : 'false');
      });
      slideImage.classList.remove('is-changing');
    }, reducedMotion ? 0 : 160);
  }
  DATA.municipalities.forEach((place, index) => {
    const dot = document.createElement('button');
    dot.className = `slide-dot${index === 0 ? ' active' : ''}`;
    dot.type = 'button';
    dot.setAttribute('aria-label', `Show ${place.name}`);
    dot.addEventListener('click', () => { renderSlide(index); restartSlideshow(); });
    slideDots.append(dot);
  });
  function restartSlideshow() {
    if (slideshowTimer) window.clearInterval(slideshowTimer);
    if (!reducedMotion && !document.hidden) slideshowTimer = window.setInterval(() => renderSlide(currentSlide + 1), 4500);
  }
  $('#prevMunicipality').addEventListener('click', () => { renderSlide(currentSlide - 1); restartSlideshow(); });
  $('#nextMunicipality').addEventListener('click', () => { renderSlide(currentSlide + 1); restartSlideshow(); });
  $('#municipalityQuizButton').addEventListener('click', () => {
    const place = DATA.municipalities[currentSlide];
    const recordIndex = DATA.records.findIndex((record) => record.municipality === place.name);
    if (recordIndex >= 0) openRecord(recordIndex);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && slideshowTimer) window.clearInterval(slideshowTimer);
    else restartSlideshow();
  });
  restartSlideshow();

  // Environmental records search and municipality filter
  const recordGrid = $('#recordGrid');
  const recordSearch = $('#recordSearch');
  const municipalityFilter = $('#municipalityFilter');
  DATA.municipalities.forEach((place) => {
    const option = document.createElement('option');
    option.value = place.name;
    option.textContent = place.name;
    municipalityFilter.append(option);
  });

  function renderRecords() {
    const query = recordSearch.value.trim().toLocaleLowerCase();
    const municipality = municipalityFilter.value;
    const filtered = DATA.records.filter((record) => {
      const matchesMunicipality = municipality === 'all' || record.municipality === municipality;
      const searchable = [record.municipality, record.title, record.category, record.description, record.impact, record.lesson, record.source, record.date].join(' ').toLocaleLowerCase();
      return matchesMunicipality && searchable.includes(query);
    });
    $('#recordCount').textContent = `${filtered.length} ${filtered.length === 1 ? 'record' : 'records'}`;
    $('#noResults').hidden = filtered.length > 0;
    recordGrid.hidden = filtered.length === 0;
    recordGrid.innerHTML = filtered.map((record) => {
      const index = DATA.records.indexOf(record);
      return `<button class="record-card" type="button" data-record-index="${index}" aria-label="View ${escapeHTML(record.title)} from ${escapeHTML(record.municipality)}">
        <span class="record-card-image"><img src="${asset(record.image)}" alt="${escapeHTML(record.municipality)} landscape" loading="lazy"><span class="record-card-index">${String(index + 1).padStart(2, '0')}</span><span class="record-card-arrow">↗</span></span>
        <span class="record-card-body"><span class="record-card-meta"><span>${escapeHTML(record.municipality)}</span><span>${escapeHTML(record.date)}</span></span><strong>${escapeHTML(record.title)}</strong><span class="record-category">${escapeHTML(record.category)}</span><span class="record-card-link">VIEW RECORD <b>↗</b></span></span>
      </button>`;
    }).join('');
  }
  recordSearch.addEventListener('input', renderRecords);
  municipalityFilter.addEventListener('change', renderRecords);
  $('#clearFilters').addEventListener('click', () => {
    recordSearch.value = '';
    municipalityFilter.value = 'all';
    renderRecords();
  });
  recordGrid.addEventListener('click', (event) => {
    const card = event.target.closest('[data-record-index]');
    if (card) openRecord(Number(card.dataset.recordIndex));
  });
  renderRecords();

  // Accessible reusable modal
  const backdrop = $('#modalBackdrop');
  const modalContent = $('#modalContent');
  let lastFocusedElement = null;
  function showModal(html) {
    lastFocusedElement = document.activeElement;
    modalContent.innerHTML = html;
    $('#contentModal').classList.toggle('account-modal', html.includes('account-auth-content'));
    backdrop.hidden = false;
    document.body.classList.add('modal-open');
    $('#modalClose').focus();
  }
  function closeModal() {
    backdrop.hidden = true;
    document.body.classList.remove('modal-open');
    modalContent.innerHTML = '';
    $('#contentModal').classList.remove('account-modal');
    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') lastFocusedElement.focus();
  }
  $('#modalClose').addEventListener('click', closeModal);
  backdrop.addEventListener('click', (event) => { if (event.target === backdrop) closeModal(); });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !backdrop.hidden) closeModal();
  });

  // Secure Eco Norte accounts and server-saved learning progress.
  const TOTAL_PROFILE_RECORDS = 12;
  const TOTAL_PROFILE_RESOURCES = 4;
  const TOTAL_PROFILE_QUIZZES = 1;
  const TOTAL_PROFILE_ITEMS = TOTAL_PROFILE_RECORDS + TOTAL_PROFILE_RESOURCES + TOTAL_PROFILE_QUIZZES;
  const EMPTY_PROGRESS = () => ({ completedRecords: [], completedResources: [], quizCompleted: false, quizHistory: [] });

  let authUser = null;
  let profileState = { activeProfileId: '', profiles: [] };
  let progressSaveQueue = Promise.resolve();
  let progressSaveWarningShown = false;

  function getActiveProfile() {
    return profileState.profiles.find((profile) => profile.id === profileState.activeProfileId) || null;
  }

  function normalizeClientProgress(progress = {}) {
    return {
      completedRecords: Array.isArray(progress.completedRecords) ? [...new Set(progress.completedRecords.filter((value) => typeof value === 'string'))].slice(0, TOTAL_PROFILE_RECORDS) : [],
      completedResources: Array.isArray(progress.completedResources) ? [...new Set(progress.completedResources.filter((value) => typeof value === 'string'))].slice(0, TOTAL_PROFILE_RESOURCES) : [],
      quizCompleted: Boolean(progress.quizCompleted),
      quizHistory: Array.isArray(progress.quizHistory) ? progress.quizHistory.slice(-30) : []
    };
  }

  function applyAuthenticatedAccount(user, progress) {
    authUser = user;
    const safeProgress = normalizeClientProgress(progress);
    profileState = {
      activeProfileId: user.id,
      profiles: [{
        id: user.id,
        name: user.displayName || user.username,
        username: user.username,
        createdAt: user.createdAt,
        ...safeProgress
      }]
    };
    renderProfileProgress();
  }

  function clearAuthenticatedAccount() {
    authUser = null;
    profileState = { activeProfileId: '', profiles: [] };
    renderProfileProgress();
  }

  function persistProfileState() {
    const profile = getActiveProfile();
    if (!authUser || !profile) return false;
    const snapshot = normalizeClientProgress(profile);
    progressSaveQueue = progressSaveQueue.catch(() => {}).then(async () => {
      const response = await fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ progress: snapshot })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Your progress could not be saved.');
      progressSaveWarningShown = false;
    });
    progressSaveQueue.catch(() => {
      if (!progressSaveWarningShown) {
        progressSaveWarningShown = true;
        showToast('Your progress could not sync right now. Please check your connection.');
      }
    });
    return true;
  }

  function profileInitials(name) {
    return String(name || 'Guest').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toLocaleUpperCase()).join('') || 'G';
  }

  function renderProfileProgress() {
    const profile = getActiveProfile();
    const name = profile ? profile.name : 'Guest';
    const records = profile ? Math.min(profile.completedRecords.length, TOTAL_PROFILE_RECORDS) : 0;
    const resources = profile ? Math.min(profile.completedResources.length, TOTAL_PROFILE_RESOURCES) : 0;
    const quiz = profile && profile.quizCompleted ? 1 : 0;
    const completed = records + resources + quiz;
    const percent = Math.round((completed / TOTAL_PROFILE_ITEMS) * 100);

    $('#profileAvatar').textContent = profileInitials(name);
    $('#profileAccountLabel').textContent = `Account: ${name}`;
    $('#profileAccountNote').textContent = authUser
      ? `Signed in as @${authUser.username}. Your progress is saved to your account.`
      : 'Create an account or log in to save your learning progress.';
    $('#profileSwitchAccount').innerHTML = authUser
      ? 'Account details <span>↗</span>'
      : 'Create account / Log in <span>↗</span>';
    $('#profileLogoutButton').hidden = !authUser;
    $('#profileProgressPercent').textContent = `App Progress: ${percent}%`;
    $('#profileCompletedTotal').textContent = `${completed} / ${TOTAL_PROFILE_ITEMS} completed`;
    $('#profileProgressBar').style.width = `${percent}%`;
    $('#profileProgressBarTrack').setAttribute('aria-valuenow', String(percent));
    $('#profileProgressDetails').textContent = `Records: ${records}/12  •  Resources: ${resources}/4  •  Quiz: ${quiz}/1`;
    $('#profileRecordsCount').textContent = `${records} / 12`;
    $('#profileResourcesCount').textContent = `${resources} / 4`;
    $('#profileQuizCount').textContent = `${quiz} / 1`;

    const latestQuiz = profile && profile.quizHistory.length ? profile.quizHistory[profile.quizHistory.length - 1] : null;
    $('#profileLastQuiz').textContent = latestQuiz
      ? `Latest Knowledge Check: ${latestQuiz.score} / ${latestQuiz.total} · ${new Date(latestQuiz.dateTaken).toLocaleDateString()}`
      : 'No Knowledge Check result saved yet.';
  }

  function markProfileItem(type, key) {
    const profile = getActiveProfile();
    if (!profile) return;
    const normalizedKey = String(key || '').trim().toLocaleLowerCase();
    if (!normalizedKey) return;
    const target = type === 'RECORD' ? profile.completedRecords
      : type === 'RESOURCE' ? profile.completedResources : null;
    if (!target || target.includes(normalizedKey)) return;
    const maximum = type === 'RECORD' ? TOTAL_PROFILE_RECORDS : TOTAL_PROFILE_RESOURCES;
    if (target.length >= maximum) return;
    target.push(normalizedKey);
    persistProfileState();
    renderProfileProgress();
  }

  function saveMainQuizResult(score, total) {
    const profile = getActiveProfile();
    if (!profile) return;
    profile.quizCompleted = true;
    profile.quizHistory.push({ score, total, dateTaken: new Date().toISOString() });
    if (profile.quizHistory.length > 30) profile.quizHistory.splice(0, profile.quizHistory.length - 30);
    persistProfileState();
    renderProfileProgress();
  }

  function showAuthModal(mode = 'register') {
    const isRegister = mode === 'register';
    showModal(`<div class="account-auth-content">
      <div class="profile-modal-icon">✳</div>
      <span class="detail-index">YOUR ECO NORTE ACCOUNT</span>
      <h2 id="modalTitle">${isRegister ? 'Create your account.' : 'Welcome back.'}</h2>
      <p>${isRegister ? 'Create a secure account to keep your Eco Norte learning progress with you.' : 'Log in to continue where you left off.'}</p>
      <div class="account-auth-tabs" role="tablist" aria-label="Account access">
        <button type="button" class="account-auth-tab${isRegister ? ' active' : ''}" data-auth-mode="register" role="tab" aria-selected="${isRegister}">Create account</button>
        <button type="button" class="account-auth-tab${!isRegister ? ' active' : ''}" data-auth-mode="login" role="tab" aria-selected="${!isRegister}">Log in</button>
      </div>
      <form class="account-auth-form" id="accountAuthForm" novalidate>
        ${isRegister ? `<div class="account-field"><label for="accountDisplayName">YOUR NAME</label><input id="accountDisplayName" name="displayName" type="text" maxlength="40" autocomplete="name" placeholder="e.g., Juan Dela Cruz" required /></div>` : ''}
        <div class="account-field"><label for="accountUsername">USERNAME</label><input id="accountUsername" name="username" type="text" minlength="3" maxlength="24" pattern="[A-Za-z0-9][A-Za-z0-9_.-]{2,23}" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Choose a username" required /></div>
        <div class="account-field"><label for="accountPassword">PASSWORD</label><input id="accountPassword" name="password" type="password" minlength="${isRegister ? '10' : '1'}" maxlength="128" autocomplete="${isRegister ? 'new-password' : 'current-password'}" placeholder="${isRegister ? 'At least 10 characters' : 'Enter your password'}" required /></div>
        ${isRegister ? `<div class="account-field"><label for="accountConfirmPassword">CONFIRM PASSWORD</label><input id="accountConfirmPassword" name="confirmPassword" type="password" minlength="10" maxlength="128" autocomplete="new-password" placeholder="Enter your password again" required /></div><p class="account-password-note">Use at least 10 characters. Usernames can contain letters, numbers, dots, dashes, and underscores.</p>` : ''}
        <p class="account-auth-error" id="accountAuthError" role="alert" hidden></p>
        <button class="button button-primary account-auth-submit" id="accountAuthSubmit" type="submit">${isRegister ? 'Create account' : 'Log in'} <span>↗</span></button>
      </form>
      <p class="account-auth-footnote">Your password is securely hashed and is never stored as readable text.</p>
      <button class="profile-guest-button" type="button" id="accountContinueGuest">Continue browsing as a guest</button>
    </div>`);

    $$('[data-auth-mode]').forEach((button) => button.addEventListener('click', () => showAuthModal(button.dataset.authMode)));
    $('#accountContinueGuest').addEventListener('click', closeModal);
    $('#accountUsername').focus();

    $('#accountAuthForm').addEventListener('submit', async (event) => {
      event.preventDefault();
      const displayName = $('#accountDisplayName')?.value.trim() || '';
      const username = $('#accountUsername').value.trim();
      const password = $('#accountPassword').value;
      const confirmPassword = $('#accountConfirmPassword')?.value;
      const errorBox = $('#accountAuthError');
      const submitButton = $('#accountAuthSubmit');
      errorBox.hidden = true;
      errorBox.textContent = '';

      if (isRegister && password !== confirmPassword) {
        errorBox.textContent = 'The passwords do not match.';
        errorBox.hidden = false;
        $('#accountConfirmPassword').focus();
        return;
      }
      if (isRegister && password.length < 10) {
        errorBox.textContent = 'Use a password with at least 10 characters.';
        errorBox.hidden = false;
        $('#accountPassword').focus();
        return;
      }
      if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{2,23}$/.test(username)) {
        errorBox.textContent = 'Choose a username with 3–24 allowed characters.';
        errorBox.hidden = false;
        $('#accountUsername').focus();
        return;
      }
      if (isRegister && !displayName) {
        errorBox.textContent = 'Please enter the name you want shown on your profile.';
        errorBox.hidden = false;
        $('#accountDisplayName').focus();
        return;
      }

      submitButton.disabled = true;
      submitButton.textContent = isRegister ? 'Creating account…' : 'Logging in…';
      try {
        const response = await fetch(isRegister ? '/api/auth/register' : '/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ displayName, username, password })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'We could not complete that request. Please try again.');
        applyAuthenticatedAccount(result.user, result.progress);
        closeModal();
        showToast(isRegister ? 'Your Eco Norte account has been created.' : `Welcome back, ${result.user.displayName || result.user.username}.`);
      } catch (error) {
        errorBox.textContent = error.message === 'Failed to fetch'
          ? 'We could not reach Eco Norte right now. Check that the website server is running and try again.'
          : error.message;
        errorBox.hidden = false;
        submitButton.disabled = false;
        submitButton.innerHTML = `${isRegister ? 'Create account' : 'Log in'} <span>↗</span>`;
      }
    });
  }

  async function signOutAccount() {
    try {
      await progressSaveQueue.catch(() => {});
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: '{}'
      });
      if (!response.ok) throw new Error('Sign out failed.');
      clearAuthenticatedAccount();
      closeModal();
      showToast('You have been signed out.');
    } catch {
      showToast('We could not sign you out right now. Please try again.');
    }
  }

  function showProfileModal() {
    if (!authUser) {
      showAuthModal('register');
      return;
    }
    showModal(`<div class="account-auth-content">
      <div class="profile-modal-icon">✳</div>
      <span class="detail-index">YOUR ECO NORTE ACCOUNT</span>
      <h2 id="modalTitle">You’re signed in.</h2>
      <p>Your learning progress is saved to this account and will be available when you log in again.</p>
      <div class="account-signed-in-card"><span>ACCOUNT USERNAME</span><strong>@${escapeHTML(authUser.username)}</strong><small>${escapeHTML(authUser.displayName || authUser.username)}</small></div>
      <button class="button button-primary account-auth-submit" type="button" id="accountSignOutModal">Sign out <span>↗</span></button>
      <button class="profile-guest-button" type="button" id="accountCloseModal">Close</button>
    </div>`);
    $('#accountSignOutModal').addEventListener('click', signOutAccount);
    $('#accountCloseModal').addEventListener('click', closeModal);
  }

  $('#profileSwitchAccount').addEventListener('click', showProfileModal);
  $('#profileLogoutButton').addEventListener('click', signOutAccount);
  renderProfileProgress();

  async function initializeAccount() {
    try {
      const response = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (response.ok && result.authenticated) applyAuthenticatedAccount(result.user, result.progress);
    } catch {
      // The page remains browseable as a guest if the account service is temporarily unreachable.
    }
    if (!authUser) {
      window.setTimeout(() => {
        if (!authUser && backdrop.hidden) showProfileModal();
      }, 450);
    }
  }
  initializeAccount();

  function buildMunicipalityQuizMarkup(municipality) {
    const quiz = DATA.municipalityQuizzes[municipality];
    if (!quiz) return '';
    return `<section class="place-quiz" id="placeQuiz" aria-label="${escapeHTML(municipality)} quiz">
      <div class="place-quiz-heading"><div><span class="detail-index">LOCAL KNOWLEDGE CHECK / ${escapeHTML(municipality.toUpperCase())}</span><h3>Test what you learned about ${escapeHTML(municipality)}.</h3><p>Three multiple-choice questions based on this municipality's Eco Norte environmental record.</p></div><span class="place-quiz-count">03 Q</span></div>
      <div class="place-quiz-body" id="placeQuizBody"></div>
    </section>`;
  }

  function setupMunicipalityQuiz(municipality) {
    const quiz = DATA.municipalityQuizzes[municipality];
    const root = $('#placeQuiz');
    if (!quiz || !root) return;
    const answers = Array(quiz.length).fill(null);
    let submitted = false;
    let message = 'Select one answer for each question, then submit your local quiz.';

    function draw() {
      const answered = answers.filter((answer) => answer !== null).length;
      const score = answers.reduce((sum, answer, i) => sum + (answer === quiz[i].answer ? 1 : 0), 0);
      $('#placeQuizBody').innerHTML = `
        <div class="place-quiz-progress"><span>${answered} / ${quiz.length} answered</span><div><i style="width:${(answered / quiz.length) * 100}%"></i></div></div>
        <p class="place-quiz-message" id="placeQuizMessage" role="status">${escapeHTML(message)}</p>
        <div class="place-quiz-questions">${quiz.map((question, index) => {
          const answer = answers[index];
          const correct = answer === question.answer;
          return `<article class="place-quiz-question${submitted ? (correct ? ' quiz-correct' : ' quiz-incorrect') : ''}" data-place-question="${index}">
            <div class="place-question-number">QUESTION 0${index + 1}</div><p>${escapeHTML(question.text)}</p>
            <div class="answer-options" role="group" aria-label="Question ${index + 1} options">
              ${question.options.map((option, optionIndex) => `<button class="answer-option${answer === optionIndex ? ' selected' : ''}${submitted && optionIndex === question.answer ? ' answer-correct' : ''}${submitted && answer === optionIndex && answer !== question.answer ? ' answer-wrong' : ''}" type="button" data-place-option="${optionIndex}" aria-pressed="${answer === optionIndex}" ${submitted ? 'disabled' : ''}><span class="answer-radio" aria-hidden="true"></span><span>${escapeHTML(option)}</span></button>`).join('')}
            </div>
            ${submitted ? `<div class="question-explanation"><strong>${correct ? 'Correct answer' : `Correct answer: ${escapeHTML(question.options[question.answer])}`}</strong><p>${escapeHTML(question.explanation)}</p></div>` : ''}
          </article>`;
        }).join('')}</div>
        <div class="place-quiz-actions">${!submitted ? `<button class="button button-primary" type="button" data-place-action="submit">Submit ${escapeHTML(municipality)} quiz <span>↗</span></button>` : `<div class="place-quiz-score"><span>YOUR SCORE</span><strong>${score} / ${quiz.length}</strong><small>${Math.round((score / quiz.length) * 100)}% correct</small></div><button class="button button-outline" type="button" data-place-action="retry">Try this quiz again ↻</button>`}</div>`;
    }

    root.addEventListener('click', (event) => {
      const answerButton = event.target.closest('[data-place-option]');
      if (answerButton && !submitted) {
        const question = answerButton.closest('[data-place-question]');
        answers[Number(question.dataset.placeQuestion)] = Number(answerButton.dataset.placeOption);
        message = 'Answer saved. Complete the remaining questions.';
        draw();
        return;
      }
      const action = event.target.closest('[data-place-action]')?.dataset.placeAction;
      if (action === 'submit' && !submitted) {
        const missing = answers.findIndex((answer) => answer === null);
        if (missing !== -1) {
          message = `Please answer Question ${missing + 1} before submitting.`;
          draw();
          const target = $(`[data-place-question="${missing}"]`, root);
          target?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
          return;
        }
        submitted = true;
        message = 'Quiz completed. Review the explanations and your score below.';
        draw();
      } else if (action === 'retry') {
        answers.fill(null);
        submitted = false;
        message = 'Select one answer for each question, then submit your local quiz.';
        draw();
      }
    });
    draw();
  }

  function openRecord(index) {
    const record = DATA.records[index];
    if (!record) return;
    markProfileItem('RECORD', record.municipality);
    // Resolve comparison images from the exact municipality image filename.
    // This avoids fragile slug generation when a municipality name contains spaces.
    const municipalityEntry = DATA.municipalities.find((place) =>
      place.name.trim().toLocaleLowerCase() === record.municipality.trim().toLocaleLowerCase()
    );
    const municipalityImage = municipalityEntry ? municipalityEntry.image : record.image;
    const comparisonBase = municipalityImage.replace(/\.[^.]+$/, '');
    const beforeImagePath = asset(`${comparisonBase}_before.jpg`);
    const afterImagePath = asset(`${comparisonBase}_after.jpg`);

    showModal(`<div class="detail-hero"><img src="${asset(record.image)}" alt="${escapeHTML(record.municipality)} landscape"><div class="detail-hero-shade"></div><div class="detail-hero-label"><span>ENVIRONMENTAL RECORD</span><small>${escapeHTML(record.municipality)} · CAMARINES NORTE</small><h2 id="modalTitle">${escapeHTML(record.title)}</h2></div></div>
      <div class="detail-content"><div class="detail-meta"><span>${escapeHTML(record.category)}</span><span>${escapeHTML(record.date)}</span></div>
        <div class="detail-section"><span class="detail-index">01 / DOCUMENTED ACTIVITY</span><h3>What was documented</h3><p>${escapeHTML(record.description)}</p></div>
        <div class="detail-section detail-section-tint"><span class="detail-index">02 / ENVIRONMENTAL CONTEXT</span><h3>Context and impact</h3><p>${escapeHTML(record.impact)}</p></div>
        <div class="detail-section"><span class="detail-index">03 / TAKEAWAY</span><h3>Lesson learned</h3><p>${escapeHTML(record.lesson)}</p></div>
        <div class="source-note"><span class="source-icon">↗</span><div><small>SOURCE INFORMATION</small><p>${escapeHTML(record.source)}</p><span>${escapeHTML(record.date)}</span></div></div>
        <div class="comparison-block"><div class="comparison-heading"><div><span class="detail-index">VISUAL COMPARISON</span><h3>Then vs. Now</h3><p>Swipe across the image to compare the two views.</p></div><span class="comparison-mark">⇆</span></div>
          <div class="comparison-frame" id="comparisonFrame" style="--split: 50%" aria-label="Before and after image comparison for ${escapeHTML(record.municipality)}">
            <img class="comparison-image comparison-image-after" src="${afterImagePath}" alt="${escapeHTML(record.municipality)} environmental condition after" loading="eager" decoding="async">
            <img class="comparison-image comparison-image-before" src="${beforeImagePath}" alt="${escapeHTML(record.municipality)} environmental condition before" loading="eager" decoding="async">
            <span class="comparison-label comparison-label-before">BEFORE</span>
            <span class="comparison-label comparison-label-after">AFTER</span>
            <span class="comparison-divider" aria-hidden="true"><span>↔</span></span>
            <input class="comparison-range" id="comparisonRange" type="range" min="0" max="100" value="50" aria-label="Drag to compare before and after pictures" aria-valuetext="50 percent">
          </div>
        </div>
        ${buildMunicipalityQuizMarkup(record.municipality)}
        <div class="detail-footer"><span>END OF RECORD</span><button class="button button-outline" type="button" id="detailClose">Close record ×</button></div>
      </div>`);
    const comparisonFrame = $('#comparisonFrame');
    const comparisonRange = $('#comparisonRange');
    comparisonRange.addEventListener('input', () => {
      comparisonFrame.style.setProperty('--split', `${comparisonRange.value}%`);
      comparisonRange.setAttribute('aria-valuetext', `${comparisonRange.value} percent`);
    });

    // If a local image is missing, show a readable message instead of a broken-image icon.
    $$('.comparison-image', comparisonFrame).forEach((image) => {
      image.addEventListener('error', () => {
        image.classList.add('image-load-failed');
        comparisonFrame.classList.add('comparison-image-error');
        const fileName = image.getAttribute('src').split('/').pop();
        let note = $('.comparison-error-note', comparisonFrame);
        if (!note) {
          note = document.createElement('span');
          note.className = 'comparison-error-note';
          note.textContent = `A comparison photo could not be loaded. Check that the website's assets/images folder is complete.`;
          comparisonFrame.append(note);
        }
        console.error('Eco Norte comparison image failed to load:', fileName);
      }, { once: true });
    });
    setupMunicipalityQuiz(record.municipality);
    $('#detailClose').addEventListener('click', closeModal);
  }


  // Pocket resources
  const resourceGrid = $('#resourceGrid');
  DATA.resources.forEach((resource, index) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'resource-card reveal';
    card.dataset.resourceIndex = String(index);
    card.innerHTML = `<span class="resource-card-top"><span>${resource.number} / RESOURCE</span><span class="resource-icon">${resource.icon}</span></span><span class="resource-category">${escapeHTML(resource.category)}</span><strong>${escapeHTML(resource.title)}</strong><span class="resource-description">${escapeHTML(resource.short)}</span><span class="resource-open">EXPLORE TOPIC <b>↗</b></span>`;
    resourceGrid.append(card);
  });
  resourceGrid.addEventListener('click', (event) => {
    const card = event.target.closest('[data-resource-index]');
    if (!card) return;
    const resource = DATA.resources[Number(card.dataset.resourceIndex)];
    markProfileItem('RESOURCE', resource.title);
    showModal(`<div class="resource-modal-content"><div class="resource-modal-icon">${resource.icon}</div><span class="detail-index">RESOURCE ${resource.number} / ${escapeHTML(resource.category)}</span><h2 id="modalTitle">${escapeHTML(resource.title)}</h2><p class="resource-modal-description">${escapeHTML(resource.description)}</p><div class="practice-list-title">HELPFUL PRACTICES</div><ul class="practice-list">${resource.practices.map((practice) => `<li><span>✓</span>${escapeHTML(practice)}</li>`).join('')}</ul><div class="resource-reminder"><span>✳</span><p>Small, consistent actions can help support healthier communities and natural environments.</p></div><button class="button button-primary" type="button" id="resourceDone">Done <span>✓</span></button></div>`);
    $('#resourceDone').addEventListener('click', closeModal);
  });

  // Multiple-choice knowledge check: local environment + responsible AI use
  const answers = Array(DATA.questions.length).fill(null);
  const quizQuestions = $('#quizQuestions');
  const quizProgressText = $('#quizProgressText');
  const quizProgressBar = $('#quizProgressBar');
  const quizMessage = $('#quizMessage');
  const quizResult = $('#quizResult');
  let quizSubmitted = false;

  function renderQuiz() {
    quizQuestions.innerHTML = DATA.questions.map((question, index) => `
      <article class="quiz-question" data-question-index="${index}">
        <div class="question-topline"><span>QUESTION ${String(index + 1).padStart(2, '0')} <i>·</i> ${escapeHTML(question.category)} <i>·</i> ${escapeHTML(question.municipality)}</span><span class="question-answered" id="questionStatus${index}">${answers[index] === null ? 'NOT ANSWERED' : 'ANSWERED'}</span></div>
        <p>${escapeHTML(question.text)}</p>
        <div class="answer-options" role="group" aria-label="Answer for question ${index + 1}">
          ${question.options.map((option, optionIndex) => `<button type="button" class="answer-option${answers[index] === optionIndex ? ' selected' : ''}" data-option="${optionIndex}" aria-pressed="${answers[index] === optionIndex}" ${quizSubmitted ? 'disabled' : ''}><span class="answer-radio" aria-hidden="true"></span><span>${escapeHTML(option)}</span></button>`).join('')}
        </div>
      </article>`).join('');
    updateQuizProgress();
  }

  function updateQuizProgress() {
    const count = answers.filter((answer) => answer !== null).length;
    quizProgressText.textContent = `${count} / ${DATA.questions.length} answered`;
    quizProgressBar.style.width = `${(count / DATA.questions.length) * 100}%`;
    if (!quizSubmitted) {
      quizMessage.textContent = count === DATA.questions.length
        ? 'All questions answered. You are ready to submit.'
        : 'Choose one answer for every question before submitting.';
    }
  }

  quizQuestions.addEventListener('click', (event) => {
    const button = event.target.closest('[data-option]');
    if (!button || quizSubmitted) return;
    const questionCard = button.closest('[data-question-index]');
    const index = Number(questionCard.dataset.questionIndex);
    answers[index] = Number(button.dataset.option);
    $$('.answer-option', questionCard).forEach((option) => {
      const selected = option === button;
      option.classList.toggle('selected', selected);
      option.setAttribute('aria-pressed', String(selected));
    });
    $(`#questionStatus${index}`).textContent = 'ANSWERED';
    questionCard.classList.remove('needs-answer');
    updateQuizProgress();
  });

  $('#submitQuiz').addEventListener('click', () => {
    const unansweredIndex = answers.findIndex((answer) => answer === null);
    if (unansweredIndex !== -1) {
      const unanswered = $(`[data-question-index="${unansweredIndex}"]`, quizQuestions);
      unanswered.classList.add('needs-answer');
      quizMessage.textContent = `Please answer Question ${unansweredIndex + 1} first.`;
      unanswered.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
      return;
    }

    quizSubmitted = true;
    const score = answers.reduce((total, answer, index) => total + (answer === DATA.questions[index].answer ? 1 : 0), 0);
    const percent = Math.round((score / DATA.questions.length) * 100);
    saveMainQuizResult(score, DATA.questions.length);
    $('#resultScore').textContent = `${score} / ${DATA.questions.length}`;
    let title, feedback;
    if (score === DATA.questions.length) {
      title = 'Excellent work!';
      feedback = `You scored ${percent}%. You showed strong knowledge of local environmental records and responsible AI use.`;
    } else if (score >= 9) {
      title = 'Great work!';
      feedback = `You scored ${percent}%. You understand many of the topics. Review the explanations below to strengthen the details.`;
    } else if (score >= 6) {
      title = 'Good progress!';
      feedback = `You scored ${percent}%. Keep learning about local conservation and how technology supports environmental work.`;
    } else {
      title = 'Keep exploring.';
      feedback = `You scored ${percent}%. Read the explanations below, explore the records and resources, then try again.`;
    }
    $('#resultTitle').textContent = title;
    $('#resultFeedback').textContent = feedback;

    DATA.questions.forEach((question, index) => {
      const card = $(`[data-question-index="${index}"]`, quizQuestions);
      const correct = answers[index] === question.answer;
      card.classList.add(correct ? 'quiz-correct' : 'quiz-incorrect');
      card.querySelectorAll('.answer-option').forEach((option) => {
        const optionIndex = Number(option.dataset.option);
        option.disabled = true;
        if (optionIndex === question.answer) option.classList.add('answer-correct');
        else if (optionIndex === answers[index] && !correct) option.classList.add('answer-wrong');
      });
      const explanation = document.createElement('div');
      explanation.className = 'question-explanation';
      const heading = document.createElement('strong');
      heading.textContent = correct ? 'Correct answer' : `Correct answer: ${question.options[question.answer]}`;
      const detail = document.createElement('p');
      detail.textContent = question.explanation;
      explanation.append(heading, detail);
      card.append(explanation);
      $(`#questionStatus${index}`).textContent = correct ? 'CORRECT' : 'REVIEW';
    });

    $('#submitQuiz').hidden = true;
    quizResult.hidden = false;
    quizMessage.textContent = 'Quiz submitted. Review the explanations below.';
    quizResult.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
  });

  $('#tryAgain').addEventListener('click', () => {
    answers.fill(null);
    quizSubmitted = false;
    quizResult.hidden = true;
    $('#submitQuiz').hidden = false;
    quizMessage.textContent = 'Choose one answer for every question before submitting.';
    renderQuiz();
    $('#quiz').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
  });
  renderQuiz();

  // Twelve independent municipality quizzes, each linked to its own local record.
  const municipalityQuizGrid = $('#municipalityQuizGrid');
  if (municipalityQuizGrid) {
    municipalityQuizGrid.innerHTML = DATA.municipalities.map((place, index) => {
      const questions = DATA.municipalityQuizzes[place.name] || [];
      return `<button class="municipality-quiz-card" type="button" data-place-quiz="${escapeHTML(place.name)}">
        <span class="municipality-quiz-card-number">${String(index + 1).padStart(2, '0')} / 12</span>
        <strong>${escapeHTML(place.name)}</strong><span>${questions.length} questions · local environmental record</span><b>START QUIZ ↗</b>
      </button>`;
    }).join('');
    municipalityQuizGrid.addEventListener('click', (event) => {
      const card = event.target.closest('[data-place-quiz]');
      if (!card) return;
      const index = DATA.records.findIndex((record) => record.municipality === card.dataset.placeQuiz);
      if (index >= 0) openRecord(index);
    });
  }

  // Eco Norte AI: answers open-ended environmental questions using a server-side model API.
  const assistantMessages = $('#assistantMessages');
  const assistantInput = $('#assistantInput');
  const assistantForm = $('#assistantForm');
  const assistantStatus = $('#assistantStatus');
  const assistantSend = $('.assistant-send', assistantForm);
  const assistantHistory = [];
  let assistantBusy = false;

  function addAssistantMessage(message, role, pending = false) {
    const wrapper = document.createElement('div');
    wrapper.className = `chat-message ${role === 'user' ? 'user-message' : 'assistant-message'}`;
    const bubble = document.createElement('div');
    bubble.className = `chat-bubble${pending ? ' chat-pending' : ''}`;
    bubble.textContent = message;
    wrapper.append(bubble);
    assistantMessages.append(wrapper);
    assistantMessages.scrollTop = assistantMessages.scrollHeight;
    return wrapper;
  }

  async function refreshAssistantStatus() {
    try {
      const response = await fetch('/api/health', { cache: 'no-store' });
      if (!response.ok) throw new Error('AI server is not available.');
      const state = await response.json();
      if (state.configured) {
        assistantStatus.innerHTML = '<i></i> Ready to help';
        assistantStatus.classList.remove('assistant-status-offline');
      } else {
        assistantStatus.innerHTML = '<i></i> Temporarily unavailable';
        assistantStatus.classList.add('assistant-status-offline');
      }
    } catch (error) {
      assistantStatus.textContent = 'Temporarily unavailable';
      assistantStatus.classList.add('assistant-status-offline');
    }
  }

  async function sendAssistantQuestion(question) {
    if (assistantBusy || !question.trim()) return;
    assistantBusy = true;
    assistantInput.disabled = true;
    assistantSend.disabled = true;
    addAssistantMessage(question, 'user');
    assistantHistory.push({ role: 'user', content: question });
    const pending = addAssistantMessage('Eco Norte AI is thinking…', 'assistant', true);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: assistantHistory.slice(-10) })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error('AI request failed.');
      const answer = String(result.answer || '').trim();
      if (!answer) throw new Error('AI request failed.');
      pending.remove();
      addAssistantMessage(answer, 'assistant');
      assistantHistory.push({ role: 'assistant', content: answer });
      if (assistantHistory.length > 12) assistantHistory.splice(0, assistantHistory.length - 12);
    } catch (error) {
      pending.remove();
      addAssistantMessage('Sorry, I can’t respond right now. Please try again later.', 'assistant');
      assistantStatus.textContent = 'Temporarily unavailable';
      assistantStatus.classList.add('assistant-status-offline');
    } finally {
      assistantBusy = false;
      assistantInput.disabled = false;
      assistantSend.disabled = false;
      assistantInput.focus();
    }
  }

  if (assistantForm && assistantInput && assistantMessages && assistantStatus && assistantSend) {
    refreshAssistantStatus();
    assistantForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const question = assistantInput.value.trim();
      if (!question) return assistantInput.focus();
      assistantInput.value = '';
      sendAssistantQuestion(question);
    });
    $$('[data-suggestion]').forEach((button) => {
      button.addEventListener('click', () => sendAssistantQuestion(button.dataset.suggestion || ''));
    });
    $('#clearAssistant').addEventListener('click', () => {
      assistantHistory.length = 0;
      assistantMessages.innerHTML = '';
      addAssistantMessage('Conversation cleared. Ask me any question about the environment.', 'assistant');
      assistantInput.focus();
    });
  } else {
    console.error('Eco Norte AI could not start: one or more chat elements are missing.');
  }

  // Scroll reveal and count-up details
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    $$('.reveal').forEach((element) => revealObserver.observe(element));
  } else {
    $$('.reveal').forEach((element) => element.classList.add('is-visible'));
  }

  // Small toast feedback
  let toastTimer;
  function showToast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2600);
  }

  // Offline support. The site still works as ordinary static files when served locally.
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js?v=15', { updateViaCache: 'none' }).catch(() => showToast('Offline caching could not be enabled in this browser.')));
  }
})();
