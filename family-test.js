if (params.get('test') === '1') initFamilyTest();

function initFamilyTest() {
  const panel = document.querySelector('#family-test');
  const reset = document.querySelector('#reset');
  const stages = [
    {
      title: 'Wybierzcie porę',
      quick: 'Ustalcie godzinę i potwierdźcie.',
      instructions: 'Ustalcie razem, o której zacząć przykładowe lekcje. Przeczytajcie pierwszy krok. W widoku „Dziecko” potwierdź wybraną godzinę. Jeśli wybierzecie inną, użyjcie opcji zmiany godziny i potwierdźcie ją w obu rolach.',
      child: 'Czy łatwo było razem wybrać porę?',
      adult: 'Czy było jasne, jak wspólnie ustalić porę?',
    },
    {
      title: 'Zmieńcie plan',
      quick: 'Zaproponujcie nową godzinę i potwierdźcie ją.',
      instructions: 'W widoku „Dziecko” zaproponuj inną godzinę, np. 16:45, jeśli jeszcze jej nie wybraliście. Zobacz, kto ma potwierdzić. Przełączcie na widok rodzica i potwierdźcie nową porę. Wróćcie do widoku „Dziecko”.',
      child: 'Czy było wiadomo, kto ma potwierdzić zmianę?',
      adult: 'Czy było jasne, kiedy po zmianie dziecko może zacząć?',
    },
    {
      title: 'Zacznijcie i rozliczcie',
      quick: 'Zacznijcie, zgłoście i zaliczcie zadania.',
      instructions: 'Dziecko naciska „Rozpocznij misję”, odhacza wszystkie przedmioty i zgłasza naukę. Stuknij „Podaj telefon”. Opiekun odsyła zadanie z krótkim powodem, np. „Brakuje jednego zadania”. Opiekun wybiera „Oddaj telefon dziecku”. Dziecko wybiera „Poprawiam misję”, sprawdza odhaczenia przedmiotów i zgłasza poprawkę, a opiekun ją zalicza. Na karcie zakupów potwierdźcie warunki, zacznijcie i zgłoście wykonanie. Sprawdźcie portfel przed zaliczeniem, po nim i po odświeżeniu.',
      child: 'Czy było wiadomo, co zrobić od startu do końca?',
      adult: 'Czy było jasne, kiedy kwota za zakupy trafia do salda?',
    },
  ];
  const moods = [['😀', 'Bardzo łatwo'], ['🙂', 'Raczej łatwo'], ['😐', 'Trochę trudno'], ['🙁', 'Bardzo trudno']];
  const noteChoices = [
    ['Wybór godziny był niejasny.', 'Godzina', 'clock'],
    ['Nie było jasne, kto ma wykonać kolejny krok.', 'Moja kolej?', 'parent'],
    ['Rozliczenie było niejasne.', 'Rozliczenie', 'wallet'],
  ];
  let survey = { step: -1, answers: [], notes: [] };
  try {
    const saved = state.survey;
    if (Number.isInteger(saved?.step) && saved.step >= -1 && saved.step <= stages.length &&
      Array.isArray(saved.answers)) {
      const notes = Array.isArray(saved.notes) ? saved.notes.filter(note =>
        typeof note?.step === 'string' && typeof note.text === 'string') : [];
      survey = { step: saved.step, answers: saved.answers, notes, changeFromVersion: saved.changeFromVersion };
    }
  } catch {
    // An unreadable response draft starts a new session.
  }

  document.body.classList.add('family-mode');

  function save() {
    return persist({ ...state, survey: structuredClone(survey) }, 'Nie udało się zapisać odpowiedzi. Zostaw tę stronę otwartą.', false);
  }

  const help = document.querySelector('#family-help');
  let showQuestions = false;
  const nextStep = document.querySelector('#family-next-step');
  const noteDialog = document.querySelector('#family-note');
  const noteForm = document.querySelector('#family-note-form');
  const noteField = document.querySelector('#family-note-text');
  const noteStatus = document.querySelector('#family-note-status');
  const noteLink = document.querySelector('#send-family-note');
  const stepNote = document.querySelector('#family-step-note');
  const stepNoteField = stepNote.querySelector('textarea');
  const stepNoteStatus = stepNote.querySelector('[role=status]');
  let stepNoteKey = '';
  let noteContext = '';

  function contextLabel(task = currentTask()) {
    const step = survey.step < 0 ? 'Jak to działa' : survey.step === stages.length ? 'Podsumowanie' : `Pytanie ${survey.step + 1} z ${stages.length}`;
    const mission = survey.step >= 0 && survey.step < stages.length && task ? ` · ${task.title} · krok ${missionCheckpoint[task.status]}/4 · ${labels[task.status]}` : '';
    return step + mission + ' · widok ' + (state.role === 'teen' ? 'Dziecko' : 'Opiekun');
  }

  function showStepNote() {
    const task = currentTask();
    const key = [survey.step, state.role, task?.id, task?.status, task?.version].join('|');
    if (key === stepNoteKey) return;
    stepNoteKey = key;
    stepNoteField.value = survey.notes.find(note => note.key === key)?.text ?? '';
    stepNoteStatus.textContent = '';
  }

  stepNoteField.addEventListener('input', () => {
    const text = stepNoteField.value.trim();
    const previous = survey.notes;
    survey.notes = previous.filter(note => note.key !== stepNoteKey);
    if (text) survey.notes.push({ key: stepNoteKey, step: contextLabel(), text });
    if (save()) {
      stepNoteStatus.textContent = text ? 'Uwaga zapisana.' : '';
      updateNoteLink();
      if (survey.step === stages.length) renderSummary();
    } else {
      survey.notes = previous;
      stepNoteStatus.textContent = 'Nie udało się zapisać uwagi.';
    }
  });

  const openNote = document.querySelector('#open-family-note');
  openNote.hidden = false;
  help.hidden = false;
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--family-help-height', help.offsetHeight + 'px');
  }).observe(help);

  function currentTask() {
    const task = state.tasks.find(item => item.id === screenTask && item.status !== 'done');
    return task ?? activeMissions(state)[0];
  }

  let recentlyAccepted = null;
  let celebrationTimer = null;

  function guidance() {
    if (survey.step < 0) return 'Razem — wybierzcie kategorię i otwórzcie misję.';
    if (screen === 'folder' || screen === 'chooser') return 'Wybierzcie misję. Plan i stawkę zobaczycie na jej karcie.';
    if (screen === 'bonus') return state.role === 'parent' ? 'Opiekun — sprawdź zgłoszenie bonusu.' : 'Dziecko — zgłoś zadanie spoza listy.';
    if (screen === 'handoff') return 'Opiekun — stuknij „Sprawdź misję”.';
    if (screen === 'return-handoff') return 'Opiekun — stuknij „Oddaj telefon dziecku”.';
    if (screen === 'correction') return 'Opiekun — wybierz powód i wyślij misję do poprawki.';
    if (survey.step === stages.length) return 'Opiekun — sprawdź podsumowanie i wybierz „Wyślij odpowiedzi”.';
    if (recentlyAccepted) {
      if (state.role === 'parent' && celebrationTimer === null) return 'Gotowe — na dole stuknijcie „Dziecko” i zobaczcie kieszonkowe.';
      if (state.role === 'teen') {
        const reward = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN', minimumFractionDigits: 0 }).format(recentlyAccepted.cents / 100);
        return recentlyAccepted.cents ? 'Brawo! Kieszonkowe +' + reward : 'Brawo! Misja zaliczona.';
      }
    }
    const current = currentTask();
    const review = state.tasks.find(task => task.status === 'review');
    if (!current) return 'Gotowe — na dole stuknijcie „Dziecko”, zobaczcie kieszonkowe i wróćcie do pytań.';
    if (review && state.role === 'teen') return 'Dziecko — stuknij „Podaj telefon”.';
    if (review || (current.status === 'agreement' && !current.approvals.parent)) {
      const switchToParent = state.role === 'parent' ? '' : 'na dole stuknij „Opiekun”, potem ';
      return 'Teraz: Opiekun — ' + switchToParent + (review
        ? 'wybierz „Akceptuj i wypłać” albo „Do poprawki”.'
        : 'stuknij „Zgadzam się na warunki”.');
    }
    const switchToChild = state.role === 'teen' ? '' : 'na dole stuknij „Dziecko”, potem ';
    if (survey.step === 1 && current.status === 'ready' && current.id === 'study' && current.version === survey.changeFromVersion) {
      return 'Teraz: Dziecko — ' + switchToChild + 'stuknij „Zaproponuj zmianę godziny”.';
    }
    if (survey.step < 2 && current.id === 'study' && current.status === 'ready') {
      return 'Teraz: Dziecko — ' + switchToChild + 'stuknij „Rozpocznij misję”. Do pytań możecie wrócić po próbie.';
    }
    const action = {
      agreement: 'Potwierdzam warunki',
      ready: 'Rozpocznij misję',
      started: 'Zgłoś wykonanie',
      revision: editingRevision === current.id ? 'Zgłoś poprawkę' : 'Poprawiam misję',
    }[current.status];
    return 'Teraz: Dziecko — ' + switchToChild + 'stuknij „' + action + '”.';
  }

  function updateGuidance(celebratedTask = null) {
    if (celebratedTask) {
      recentlyAccepted = state.tasks.find(task => task.id === celebratedTask) ?? null;
      clearTimeout(celebrationTimer);
      celebrationTimer = null;
    }
    if (recentlyAccepted && state.role === 'teen' && celebrationTimer === null) {
      celebrationTimer = setTimeout(() => {
        recentlyAccepted = null;
        celebrationTimer = null;
        updateGuidance();
      }, 3000);
    }
    help.hidden = screen === 'start' && !showQuestions;
    nextStep.textContent = guidance();
    showStepNote();
  }

  function mailto(subject, body) {
    const suffix = familySession ? ' · sesja ' + familySession : '';
    return 'mailto:tomaszgrzywnowicz@gmail.com?subject=' + encodeURIComponent(subject + suffix) + '&body=' + encodeURIComponent(body);
  }

  function notesSummary(notes) {
    return notes.length ? '\n\nUwagi z testu:\n' + notes.map(note => '- ' + note.step + ': ' + note.text).join('\n') : '';
  }

  function draftNote() {
    const text = noteField.value.trim();
    return text ? { step: noteContext, text } : null;
  }

  function updateNoteLink() {
    const note = draftNote();
    const notes = note ? [...survey.notes, note] : survey.notes;
    noteLink.setAttribute('aria-disabled', String(notes.length === 0));
    if (notes.length) noteLink.href = mailto('Fair Play — uwagi z testu', summary(notes));
    else noteLink.removeAttribute('href');
  }

  document.querySelector('#open-family-note').addEventListener('click', () => {
    if (!noteField.value.trim()) noteContext = contextLabel();
    document.querySelector('#family-note-step').textContent = noteContext;
    noteStatus.textContent = '';
    updateNoteLink();
    noteDialog.showModal();
    noteField.focus();
  });
  document.querySelector('#close-family-note').addEventListener('click', () => noteDialog.close());
  noteField.addEventListener('input', () => {
    noteField.setCustomValidity('');
    updateNoteLink();
  });
  function keepNote() {
    const note = draftNote();
    if (!note) return false;
    survey.notes.push(note);
    if (!save()) {
      survey.notes.pop();
      noteStatus.textContent = 'Nie udało się zapisać uwagi. Możesz wysłać wpisaną treść teraz.';
      return false;
    }
    noteField.value = '';
    noteStatus.textContent = 'Uwaga zapisana.';
    updateNoteLink();
    if (survey.step === stages.length) renderSummary();
    return true;
  }
  noteForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!draftNote()) {
      noteField.setCustomValidity('Wpisz krótką uwagę.');
      noteField.reportValidity();
      return;
    }
    keepNote();
  });
  noteLink.addEventListener('click', event => {
    if (!noteLink.hasAttribute('href')) { event.preventDefault(); return; }
    if (draftNote()) keepNote();
  });
  app.addEventListener('fair-play-rendered', event => updateGuidance(event.detail.celebratedTask));

  function choices(person, question) {
    return `<fieldset><legend>${question}</legend><div class="moods">${moods.map(([emoji, label], index) =>
      `<label class="mood"><input type="radio" name="${person}" value="${index}" required><span><b aria-hidden="true">${emoji}</b>${label}</span></label>`
    ).join('')}</div></fieldset>`;
  }

  function summary(notes = survey.notes) {
    const heading = familySession ? 'Kod sesji: ' + familySession + '\n\n' : '';
    return heading + stages.map((stage, index) => {
      const answer = survey.answers[index] || {};
      const rating = person => moods[answer[person]]?.join(' ') || 'Bez odpowiedzi';
      return `Pytanie ${index + 1} · ${stage.title}\nDziecko: ${rating('child')}\nOpiekun: ${rating('adult')}${typeof answer.note === 'string' && answer.note.trim() ? '\nCo było niejasne: ' + answer.note.trim() : ''}`;
    }).join('\n\n') + notesSummary(notes);
  }

  function renderSummary() {
    const body = summary();
    panel.querySelector('#family-summary').value = body;
    panel.querySelector('#send-family-answers').href = mailto('Fair Play — odpowiedzi po teście', body);
  }

  const testLink = document.querySelector('#return-to-test');


  function setQuestions(show) {
    showQuestions = show;
    panel.hidden = !show || survey.step < 0;
    app.hidden = show && survey.step >= 0;
    if (show && survey.step >= 0) {
      screenBack.hidden = false;
      screenTitle.textContent = survey.step === stages.length ? 'Wasze odpowiedzi' : 'Pytania testu';
    }
  }

  testLink.querySelector('a').addEventListener('click', event => {
    event.preventDefault();
    setQuestions(true);
    draw(true);
  });

  screenBack.addEventListener('click', event => {
    if (!showQuestions) return;
    event.stopPropagation();
    setQuestions(false);
    render();
    focusVisible(screenTitle);
  });

  panel.addEventListener('click', event => {
    if (!event.target.closest('.mission-link')) return;
    event.preventDefault();
    setQuestions(false);
    render();
    focusVisible(screenTitle);
  });

  app.addEventListener('fair-play-rendered', () => {
    if (showQuestions) setQuestions(true);
  });

  root.addEventListener('click', event => {
    if (survey.step !== -1 || !event.target.closest('[data-folder], [data-action="open-chooser"], [data-action="open-mission"], [data-action="open-wallet"]')) return;
    survey.step = 0;
    draw();
    save();
  }, { capture: true });

  function draw(focus = false) {
    const active = survey.step >= 0;
    document.body.classList.toggle('family-active', active);
    testLink.hidden = !active;
    const stage = stages[survey.step];
    const finish = '<h1>Wasze odpowiedzi</h1><p>Sprawdźcie podsumowanie. „Wyślij odpowiedzi” otworzy gotową wiadomość w poczcie. Aby ją przekazać, naciśnijcie „Wyślij” w poczcie. Jeśli poczta się nie otworzy, skopiujcie tekst i wklejcie go w odpowiedzi na zaproszenie.</p><label>Podsumowanie odpowiedzi<textarea id="family-summary" rows="11" readonly></textarea></label><div class="actions"><a id="send-family-answers" class="primary mail-button">Wyślij odpowiedzi</a></div><p>Odpowiedzi zostają na tym urządzeniu, dopóki ich nie wyczyścicie. Strona nie sprawdza, czy e-mail został wysłany.</p>';
    const back = survey.step >= 0 ? '<div class="actions family-nav"><button type="button" data-back>Wstecz</button><button type="button" data-clear>Zacznij od nowa</button></div>' : '';
    panel.innerHTML = `<div class="card family-card${survey.step < 0 ? ' portal-card' : ''}">${stage ?
      `<div class="mission-progress" aria-label="Pytanie ${survey.step + 1} z ${stages.length}">${['clock', 'change', 'agree'].map((name, index) => `<span${index === survey.step ? ' aria-current="step"' : ''}>${icon(name)}</span>`).join('')}</div><h1>${stage.title}</h1><p class="muted">Pytanie ${survey.step + 1} z ${stages.length}</p><p>${stage.quick}</p><details class="mission-details"><summary>Podpowiedź</summary><p>${stage.instructions}</p></details><p><a class="mission-link" href="#app">${icon('path')}Przejdź do zadania</a></p><p>Po próbie wybierzcie po jednej buźce.</p><form>${choices('child', stage.child)}${choices('adult', stage.adult)}${quickChoices('note', 'Szybki wybór uwagi opiekuna', noteChoices, survey.answers[survey.step]?.note)}<label>Co było niejasne? (dla opiekuna, opcjonalne)<textarea name="note" rows="2" maxlength="160" placeholder="Bez imion i danych dziecka"></textarea></label><button class="primary">${survey.step === stages.length - 1 ? 'Zobacz podsumowanie' : 'Dalej'}</button></form>`
      : survey.step < 0 ? '' : finish}${back}<p role="status"></p></div>`;
    if (stage) {
      const form = panel.querySelector('form');
      const answer = survey.answers[survey.step] || {};
      for (const person of ['child', 'adult']) {
        const input = Array.from(form.elements[person]).find(item => item.value === answer[person]);
        if (input) input.checked = true;
      }
      form.elements.note.value = answer.note || '';
    } else if (survey.step === stages.length) {
      renderSummary();
    }
    setQuestions(showQuestions);
    updateGuidance();
    if (focus && !panel.hidden) {
      const heading = panel.querySelector('h1');
      heading.tabIndex = -1;
      focusVisible(heading);
    }
  }

  function capture(form) {
    const values = new FormData(form);
    survey.answers[survey.step] = { child: values.get('child'), adult: values.get('adult'), note: values.get('note') };
    save();
  }

  panel.addEventListener('input', event => capture(event.target.form));
  panel.addEventListener('submit', event => {
    event.preventDefault();
    capture(event.target);
    survey.step += 1;
    if (survey.step === 1) survey.changeFromVersion = state.tasks.find(task => task.id === 'study')?.version;
    draw(true);
    save();
  });
  panel.addEventListener('click', event => {
    if (event.target.closest('[data-back]')) {
      if (survey.step === 0) {
        setQuestions(false);
        openScreen('start');
      } else {
        survey.step -= 1;
      }
      draw(true);
      save();
    }
    if (event.target.closest('[data-clear]')) reset.click();
  });

  // Handle the joint reset before the original demo handler sees the click.
  reset.addEventListener('click', event => {
    event.stopImmediatePropagation();
    if (!confirm('Wyczyścić odpowiedzi i zacząć test od nowa?')) return;
    const cleared = { ...defaultState(), theme: state.theme, survey: { step: -1, answers: [], notes: [] } };
    if (persist(cleared, 'Przeglądarka nie pozwoliła wyczyścić zapisu.')) location.reload();
  }, { capture: true });
  draw();
}
