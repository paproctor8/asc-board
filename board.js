(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const taskNames = ['H&P signed', 'Consent signed', 'Site marked'];
  const sample = [
    ['07:00', 1, 'James Foster', 'Right knee arthroscopy', 'Carstensen', [true,true,true]],
    ['07:45', 2, 'Leah Morgan', 'Left rotator cuff repair', 'Carstensen', [true,false,true]],
    ['08:00', 3, 'Alan Brooks', 'Left meniscus repair', 'Johnson', [true,true,true]],
    ['09:00', 1, 'Dana Cole', 'Right ACL reconstruction', 'Carstensen', [true,true,false]],
    ['09:30', 3, 'Owen Hart', 'Left knee arthroscopy', 'Johnson', [true,true,true]],
    ['10:45', 2, 'Sarah Reed', 'Right shoulder arthroscopy', 'Carstensen', [true,false,false]],
    ['11:00', 3, 'Nina Ellis', 'Right meniscus repair', 'Johnson', [false,false,false]],
    ['13:00', 1, 'Gavin Bell', 'Left ACL reconstruction', 'Carstensen', [false,false,false]]
  ];
  const dateInput = $('date');
  const pending = $('pending');
  const board = document.querySelector('.board');
  const picker = [...document.querySelectorAll('[data-surgeon]')];
  const archive = $('finished');
  const confirmation = $('confirm-box');
  const addBox = $('add-box');
  const ready = c => c.tasks.every(Boolean);
  const formatDay = new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'});
  const svg = symbol => '<svg class="icon" aria-hidden="true"><use href="#' + symbol + '"/></svg>';
  const setText = (root, selector, text) => { root.querySelector(selector).textContent = text; };
  function today() {
    const t = new Date();
    return [t.getFullYear(), t.getMonth()+1, t.getDate()].map(n => String(n).padStart(2,'0')).join('-');
  }
  function clock(time) {
    const [h,m] = time.split(':');
    return (+h % 12 || 12) + ':' + m + (+h < 12 ? ' AM' : ' PM');
  }
  let date = today();
  let surgeon = 'all';
  let cases = [];
  let candidate = null;
  let undoAction = null;
  let undoTimer;

  function clearUndo() {
    clearTimeout(undoTimer);
    $('undo-notice').hidden = true;
    undoAction = null;
  }
  function offerUndo(message, action) {
    clearUndo();
    $('say').textContent = message;
    $('undo-caption').textContent = message;
    $('undo-notice').hidden = false;
    undoAction = action;
    undoTimer = setTimeout(clearUndo,6500);
  }
  $('undo').addEventListener('click', () => {
    const action = undoAction;
    clearUndo();
    if (action) action();
  });

  function focusNear(c) {
    const other = activeRows().filter(row => !row.item.hidden);
    const next = other.find(row => row.time >= c.time) || other.at(-1);
    const control = next ? next.inputs[0] : !$('show-all').hidden ? $('show-all') : archive.querySelector('summary');
    control.focus({preventScroll:true});
  }

  function changeTask(c, j) {
    clearUndo();
    c.tasks[j] = c.inputs[j].checked;
    render();
    $('say').textContent = c.name + (ready(c) ? ' is ready.' : ' is not ready.');
    if (pending.checked && ready(c)) {
      focusNear(c);
      offerUndo(c.name + ' ready', () => {
        c.tasks[j] = false;
        render();
        c.inputs[j].focus();
        $('say').textContent = c.name + ' restored.';
      });
    }
  }

  function finish(c) {
    c.finished = true;
    render();
    focusNear(c);
    offerUndo(c.name + ' finished', () => reopen(c));
  }
  function finishRequest(c) {
    if (ready(c)) return finish(c);
    candidate = c;
    const count = c.tasks.filter(done => !done).length;
    $('finish-title').textContent = 'Finish ' + c.name + '’s case?';
    $('remaining').textContent = count + (count === 1 ? ' task is' : ' tasks are') +
      ' still unchecked. The case will move to Finished with its checklist unchanged.';
    confirmation.returnValue = '';
    confirmation.showModal();
  }
  confirmation.addEventListener('close', () => {
    if (confirmation.returnValue === 'finish' && candidate) finish(candidate);
    candidate = null;
  });
  function reopen(c) {
    clearUndo();
    c.finished = false;
    if (ready(c)) pending.checked = false;
    render();
    c.inputs[0].focus({preventScroll:true});
    c.item.scrollIntoView({block:'nearest'});
    $('say').textContent = c.name + ' returned to the active list.';
  }

  // Each case owns its controls, even when two cases have identical names or times.
  function createCase(day, time, room, name, procedure, doctor, tasks = [false,false,false]) {
    const c = {day, time, room, name, procedure, doctor, tasks:[...tasks], finished:false};
    const item = document.createElement('tr');
    c.item = item;
    const timeLabel = clock(time);
    const fullDoctor = 'Dr. ' + doctor;
    const who = name + ', ' + timeLabel + ', OR ' + room;
    item.innerHTML =
      '<td class="slot"><div class="clock"></div><div class="room"></div></td>' +
      '<th class="details" scope="row"><div class="identity"><span class="mobile-state status"></span><div class="person">' +
        '<div class="patient"></div><div class="mobile-slot"><span class="slot-time"></span><span class="wide-room"></span></div><div class="case-note"><span class="compact-room"></span><div class="small-doctor"></div>' +
        '<div class="procedure"></div></div></div></div></th>' +
      '<td class="surgeon"></td>' +
      taskNames.map(() => '<td><label class="task"><input type="checkbox">' + svg('check') + '</label></td>').join('') +
      '<td class="result"><span class="status"></span></td>' +
      '<td class="finish-col"><button class="finish" type="button">' + svg('flag') + '</button></td>';
    setText(item,'.clock',timeLabel);
    setText(item,'.room','OR ' + room);
    setText(item,'.patient',name);
    setText(item,'.slot-time',timeLabel);
    setText(item,'.wide-room',' · OR ' + room);
    setText(item,'.compact-room','OR ' + room);
    setText(item,'.small-doctor',fullDoctor);
    setText(item,'.procedure',procedure);
    setText(item,'.surgeon',fullDoctor);
    c.badges = item.querySelectorAll('.status');
    c.inputs = [...item.querySelectorAll('input')];
    c.inputs.forEach((checkbox,j) => {
      checkbox.setAttribute('aria-label', name + ', ' + taskNames[j] + ', ' + timeLabel + ', OR ' + room);
      checkbox.addEventListener('change', () => changeTask(c,j));
    });
    const flag = item.querySelector('.finish');
    flag.setAttribute('aria-label','Finish case for ' + who);
    flag.title = 'Finish case';
    flag.addEventListener('click', () => finishRequest(c));
    c.record = document.createElement('li');
    c.record.innerHTML = '<div><strong></strong><span></span></div><button class="quiet action" type="button">Reopen</button>';
    setText(c.record,'strong',name);
    setText(c.record,'span',timeLabel + ' · OR ' + room + ' · ' + fullDoctor + (procedure ? ' · ' + procedure : ''));
    const back = c.record.querySelector('button');
    back.setAttribute('aria-label','Reopen case for ' + who);
    back.addEventListener('click', () => reopen(c));
    cases.push(c);
    return c;
  }

  const inView = c => c.day === date && (surgeon === 'all' || surgeon === c.doctor);
  const activeRows = () => cases.filter(c => inView(c) && !c.finished);
  function rebuild() {
    cases.sort((a,b) => a.time.localeCompare(b.time) || a.room-b.room);
    const current = cases.filter(c => c.day === date);
    $('list').replaceChildren(...current.map(c => c.item));
    $('archive').replaceChildren(...current.map(c => c.record));
    render();
  }

  function render() {
    const active = activeRows();
    const finished = cases.filter(c => c.finished && inView(c));
    const countReady = active.filter(ready).length;
    const hasVisible = active.length > (pending.checked ? countReady : 0);
    dateInput.value = date;
    $('day').dateTime = date;
    $('day').textContent = formatDay.format(new Date(date + 'T12:00:00'));
    $('today').hidden = date === today();
    $('ready-count').textContent = countReady + ' ready';
    $('pending-count').textContent = (active.length-countReady) + ' not ready';
    picker.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.surgeon === surgeon)));
    board.classList.toggle('single',surgeon !== 'all');
    for (const c of cases) {
      if (c.day !== date) continue;
      const done = ready(c);
      c.item.hidden = !inView(c) || c.finished || (pending.checked && done);
      c.record.hidden = !inView(c) || !c.finished;
      if (c.item.hidden) continue;
      c.badges.forEach((badge,index) => {
        badge.classList.toggle('ready',done);
        badge.innerHTML = svg(done ? 'check' : 'minus') +
          '<span class="' + (index === 0 ? 'sr' : '') + '">' + (done ? 'Ready' : 'Not ready') + '</span>';
      });
      c.inputs.forEach((checkbox,j) => { checkbox.checked = c.tasks[j]; });
    }
    $('list').hidden = !hasVisible;
    $('empty').hidden = hasVisible;
    const noCases = !active.length && !finished.length;
    $('empty-icon').classList.toggle('no-cases', noCases);
    $('empty-icon').innerHTML = svg(noCases ? 'calendar' : 'check');
    $('empty-title').textContent = active.length ? 'All active cases are ready' :
      finished.length ? 'All cases finished' : 'No cases scheduled';
    $('show-all').hidden = hasVisible || active.length === 0;
    archive.hidden = finished.length === 0;
    if (archive.hidden) archive.open = false;
    $('finished-count').textContent = 'Finished (' + finished.length + ')';
  }

  function changeView() {
    clearUndo();
    rebuild();
    $('say').textContent = $('day').textContent + ', ' + (surgeon === 'all' ? 'All surgeons' : 'Dr. ' + surgeon) +
      '. ' + $('ready-count').textContent + ', ' + $('pending-count').textContent + '.';
  }
  function selectDay(day) {
    date = day;
    archive.open = false;
    changeView();
  }
  dateInput.addEventListener('change', () => {
    if (dateInput.value && dateInput.validity.valid) selectDay(dateInput.value);
    else dateInput.value = date;
  });
  $('today').addEventListener('click', () => selectDay(today()));
  picker.forEach(b => b.addEventListener('click', () => {
    surgeon = b.dataset.surgeon;
    changeView();
  }));
  pending.addEventListener('change', changeView);
  $('show-all').addEventListener('click', () => {
    pending.checked = false;
    changeView();
    pending.focus();
  });

  $('add').addEventListener('click', () => {
    $('new-case').reset();
    $('case-date').value = date;
    $('case-surgeon').value = surgeon === 'all' ? 'Carstensen' : surgeon;
    $('case-room').value = surgeon === 'Johnson' ? '3' : '1';
    $('case-time').value = '07:00';
    addBox.showModal();
  });
  $('cancel-add').addEventListener('click', () => addBox.close());
  $('new-case').addEventListener('submit', event => {
    event.preventDefault();
    const name = $('patient-name').value.trim();
    if (!name) return $('patient-name').focus();
    const day = $('case-date').value;
    const doctor = $('case-surgeon').value;
    const c = createCase(day, $('case-time').value, Number($('case-room').value), name,
      $('procedure').value.trim(), doctor);
    if (surgeon !== 'all') surgeon = doctor;
    addBox.close();
    selectDay(day);
    c.item.scrollIntoView({block:'nearest'});
    offerUndo('Case added', () => {
      cases = cases.filter(row => row !== c);
      rebuild();
      $('say').textContent = 'Case removed.';
    });
  });
  function reset() {
    clearUndo();
    date = today();
    cases = [];
    sample.forEach(row => createCase(date, ...row));
    surgeon = 'all';
    pending.checked = false;
    archive.open = false;
    rebuild();
  }
  $('reset').addEventListener('click', () => {
    const previous = {cases,date,surgeon,filter:pending.checked};
    reset();
    window.scrollTo({top:0});
    offerUndo('Sample day restored', () => {
      cases = previous.cases;
      date = previous.date;
      surgeon = previous.surgeon;
      pending.checked = previous.filter;
      rebuild();
    });
  });
  reset();
})();
