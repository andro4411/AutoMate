'use strict';
(() => {
  const KEY = 'uiLanguage';
  const translations = {
    'TAB AUTOMATION, SIMPLIFIED':'АВТОМАТИЗАЦИЯ ВКЛАДОК ПРОЩЕ',
    'Clicker':'Кликер','Key Presser':'Нажатие клавиш','Sequence':'Последовательность','Auto Scroll':'Автопрокрутка','Auto Refresh':'Автообновление',
    'Ready on this tab':'Готово на этой вкладке','Start':'Старт','Stop':'Стоп','Finding current tab…':'Поиск текущей вкладки…','Open a website tab':'Откройте вкладку с сайтом',
    'EXACT TAB ONLY':'ТОЛЬКО ЭТА ВКЛАДКА','Modifiers':'Модификаторы','Action':'Действие','Tap':'Нажатие','Hold down':'Удерживать',
    'Priority keys':'Приоритетные клавиши','Optional · off':'Необязательно · выкл.','Pause the first key while scheduled priority keys run.':'Приостанавливать первую клавишу, пока работают приоритетные клавиши.',
    'Second key':'Вторая клавиша','Third key':'Третья клавиша','Independent interval and press count':'Отдельный интервал и число нажатий',
    'Record key':'Записать клавишу','Press count':'Количество нажатий','presses per burst':'нажатий за серию','Every':'Каждые',
    'Repeat keys and shortcuts in this tab.':'Повторяйте нажатия клавиш и сочетания на этой вкладке.',
    'Click where you need, at your own pace.':'Кликайте в нужном месте с выбранной скоростью.','Position':'Положение','Follow cursor':'За курсором','Fixed point':'Фиксированная точка','Element':'Элемент','Smart detect':'Умное обнаружение',
    'Record position':'Записать позицию','Choose an exact spot to switch to Fixed point.':'Выберите точное место для режима фиксированной точки.',
    'Smart Element Detection':'Умное обнаружение элементов','Wait for one visible, enabled match, then click its current position.':'Дождаться видимого и активного элемента, затем нажать на него.',
    'Find by':'Искать по','Button text':'Тексту кнопки','CSS selector':'CSS-селектор','Text match':'Совпадение текста','Exact text':'Полное совпадение','Contains text':'Содержит текст','Wait up to':'Ожидать до',
    'Coordinates':'Координаты','Mouse button':'Кнопка мыши','Left click':'Левая кнопка','Middle click':'Средняя кнопка','Right click':'Правая кнопка',
    'Sequence Builder':'Конструктор последовательностей','Build a repeatable flow, one step at a time.':'Создавайте повторяемые сценарии шаг за шагом.',
    'Once':'Один раз','Fixed cycles':'Фиксированное число циклов','Until stopped':'До остановки','Repeat':'Повтор','Save':'Сохранить','Load':'Загрузить','Delete preset':'Удалить пресет',
    'Relaxed':'Медленно','Balanced':'Сбалансированно','Active':'Активно','Settings':'Настройки','Appearance':'Оформление','Light':'Светлая','Dark':'Тёмная',
    'Save defaults':'Сохранить настройки','Automation Hub':'Центр автоматизации','Help & FAQ':'Помощь и FAQ','Help':'Помощь','Back to app':'Назад в приложение',
    'Ready':'Готово','Running in this tab':'Работает на этой вкладке','Refreshing this tab':'Обновление этой вкладки','Start refreshing':'Начать обновление','Start sequence':'Запустить последовательность',
    'Record Actions':'Записать действия','Stop recording':'Остановить запись','Profile name':'Название профиля','Preset name':'Название пресета',
    'Search workflows…':'Поиск сценариев…','Search templates':'Поиск шаблонов','All templates':'Все шаблоны','Run History':'История запусков','Overview':'Обзор','Workflows':'Сценарии','Templates':'Шаблоны',
    'Selected tab':'Выбранная вкладка','Available tabs…':'Доступные вкладки…','Local by design':'Локальная работа','Different Tabs. Different Actions.':'Разные вкладки. Разные действия.',
    'Workspace':'Рабочая область','All features available':'Все функции доступны','Skip to workspace':'Перейти к рабочей области',
    'Opening your workspace…':'Открываем рабочую область…','Loading local workflows and diagnostics.':'Загружаем локальные сценарии и диагностику.',
    'Change language':'Сменить язык','Switch to light mode':'Включить светлую тему','Switch to dark mode':'Включить тёмную тему','Dark mode':'Тёмная тема','Light mode':'Светлая тема','Language':'Язык интерфейса','Choose the language for AutoMate.':'Выберите язык интерфейса AutoMate.',
    'English':'English','Русский':'Русский','Current language':'Текущий язык',
    'Click':'Клик','Key press':'Нажатие клавиши','Wait':'Ожидание','Scroll':'Прокрутка','Text':'Текст','Condition':'Условие',
    'Enable second key':'Включить вторую клавишу','Enable third key':'Включить третью клавишу','Key':'Клавиша','Interval':'Интервал','Rate':'Частота',
    'Step':'Шаг','clicks':'кликов','presses':'нажатий','refreshes':'обновлений','scrolls':'прокруток','actions':'действий',
    'Pause workflow':'Приостановить сценарий','Stop workflow':'Остановить сценарий','Skip step':'Пропустить шаг','Retry':'Повторить',
    'Search run history':'Поиск истории запусков','Search workflow, status or error…':'Поиск сценария, статуса или ошибки…',
    'Before':'До','After':'После','Close dialog':'Закрыть окно','Dismiss notification':'Скрыть уведомление',
    'Choose JSON file':'Выбрать файл JSON','Import workflow template':'Импорт шаблона сценария',
    'Save the current sequence as a new profile':'Сохранить текущую последовательность как новый профиль',
    'The first reload starts after':'Первая перезагрузка начнётся через',
    'Key remains down until stopped':'Клавиша удерживается до остановки',
    'Minimum interval is 100 ms':'Минимальный интервал — 100 мс',
    'Use Tap to enable priority key bursts.':'Выберите «Нажатие», чтобы включить приоритетные серии клавиш.',
    'Record position prepares the debugging bar, then lets you click the exact spot on the webpage.':'Запись позиции подготовит панель отладки, затем нажмите точное место на веб-странице.',
    'Scroll is locked to this tab. Direction, speed and stop condition are independent per tab.':'Прокрутка выполняется только на этой вкладке. Направление, скорость и условие остановки задаются отдельно.',
    'Input stays in this tab. During priority bursts, the First key pauses; Second and Third run sequentially.':'Ввод выполняется на этой вкладке. Во время приоритетной серии первая клавиша приостанавливается, вторая и третья выполняются по очереди.',
    'Element targets follow their position on the page; fixed point uses viewport coordinates.':'Элементы отслеживают своё положение на странице; фиксированная точка использует координаты окна.',
    'Moves with your pointer on this page; when you switch tabs, clicks stay at its last position.':'Следует за указателем на этой странице. При переключении вкладки используется последняя известная позиция.',
    '10,000 ms = 10 seconds. Stops with a message if no unique match appears.':'10 000 мс = 10 секунд. Если уникальный элемент не найден, появится сообщение.',
    'Automation Hub · AutoMate':'Центр автоматизации · AutoMate',
    'AutoMate · Automation Hub':'AutoMate · Центр автоматизации',
    'Auto Clicker':'Автокликер','Record points':'Записать точки','Record points saves exact X/Y positions, one step per click. Record Actions captures page controls, text and scrolling. Both prepare the debugging bar first.':'Запись точек сохраняет точные координаты X/Y, по одной точке за клик. Запись действий фиксирует элементы страницы, текст и прокрутку. Перед началом оба режима подготовят панель отладки.',
    'Recording actions in this tab':'Запись действий на этой вкладке','Stop from this popup or the on-page bar to save. Recognized sensitive fields are skipped.':'Остановите запись в этом окне или на панели страницы. Распознанные поля с конфиденциальными данными пропускаются.',
    'Steps':'Шаги','0 steps':'0 шагов','View details':'Подробнее','Record Actions':'Записать действия','Clear':'Очистить','Record actions or add steps.':'Запишите действия или добавьте шаги.',
    'Edit details and use ↑ ↓ to reorder.':'Изменяйте параметры и используйте ↑ ↓ для изменения порядка.','Choose repeats and press Start.':'Выберите повторы и нажмите «Старт».',
    'Detect waits for a matching element. Execution stays in the selected tab.':'Обнаружение ожидает подходящий элемент. Выполнение остаётся на выбранной вкладке.',
    'Build your first flow. Record actions on the page, or add a click, text, scroll, key, detection or wait step.':'Создайте первый сценарий. Запишите действия на странице или добавьте клик, текст, прокрутку, клавишу, поиск элемента или ожидание.',
    'Between cycles':'Между циклами','Saved profiles…':'Сохранённые профили…','Keep the page moving at your pace.':'Прокручивайте страницу в удобном темпе.',
    'Smooth Random Scrolling':'Плавная случайная прокрутка','Slow, fluid page movement with varied distances and pauses.':'Плавное движение страницы с меняющимися расстояниями и паузами.',
    'Movement style':'Стиль движения','Auto-reverses at top / bottom':'Автоматически меняет направление вверху и внизу',
    'DIRECTION':'НАПРАВЛЕНИЕ','Up':'Вверх','Down':'Вниз','Left':'Влево','Right':'Вправо','Wheel steps':'Шаги колеса','≈ 120 px per step':'≈ 120 пикселей за шаг',
    'Scroll position':'Положение прокрутки','Page center':'Центр страницы','Last cursor position':'Последняя позиция курсора','Variable interval':'Переменный интервал','(random)':'(случайно)',
    'From':'От','to':'до','Start delay':'Задержка запуска','Stop after':'Остановить после','SAVED PRESETS':'СОХРАНЁННЫЕ ПРЕСЕТЫ','For this browser':'Для этого браузера',
    'Scrolls the current tab even when you switch tabs. Some websites handle wheel input differently.':'Прокручивает текущую вкладку, даже если вы переключились на другую. Некоторые сайты по-разному обрабатывают прокрутку.',
    'Auto Refresher':'Автообновление','Reload this page on your schedule.':'Перезагружайте эту страницу по расписанию.',
    'Refresh every':'Обновлять каждые','seconds':'секунд','Random interval':'Случайный интервал','Choose a new delay after each reload.':'Выбирать новую задержку после каждой перезагрузки.',
    'The first reload starts after 30 seconds.':'Первая перезагрузка начнётся через 30 секунд.','Could not save appearance: ':'Не удалось сохранить оформление: ','Could not save shortcuts: ':'Не удалось сохранить сочетания клавиш: ','Fixed refresh count':'Фиксированное число обновлений','Refresh count':'Количество обновлений',
    'Only this tab reloads.':'Перезагружается только эта вкладка.','The next delay starts after the page finishes loading. You can switch tabs or close this popup while it runs. Reloading may clear unsaved form input.':'Следующая задержка начинается после полной загрузки страницы. Во время работы можно переключать вкладки или закрыть это окно. Перезагрузка может удалить несохранённые данные формы.',
    'Custom':'Свой интервал','Fixed count':'Фиксированное количество','Keys are sent to the target tab, even if you switch to another tab. Webpage input focus still matters.':'Клавиши отправляются в целевую вкладку, даже если вы переключились на другую. При этом важно, какое поле страницы находится в фокусе.',
    'Elapsed':'Прошло','Next refresh':'Следующее обновление','Cycle':'Цикл','In step':'На шаге','PREFERENCES':'ПАРАМЕТРЫ',
    'Personalize your shortcuts, appearance, and extension preferences.':'Настройте сочетания клавиш, оформление и параметры расширения.',
    'Quick actions for the current tab':'Быстрые действия для текущей вкладки','Start / Stop':'Старт / Стоп',"Toggle this tab's automation":'Запустить или остановить автоматизацию этой вкладки',
    'Stop automation':'Остановить автоматизацию','Stop only the current tab':'Остановить только текущую вкладку','Reset shortcuts':'Сбросить сочетания клавиш',
    'Custom shortcuts work while this popup is open. Browser-wide extension shortcuts are managed separately in Chrome or Edge.':'Пользовательские сочетания работают, пока открыто это окно. Общие сочетания расширения настраиваются отдельно в Chrome или Edge.',
    'Browser shortcut settings':'Настройки сочетаний браузера','Choose your preferred theme':'Выберите тему оформления',
    'Reset & maintenance':'Сброс и обслуживание','Start fresh when you need to':'Начните с чистого листа, когда потребуется',
    'Remove saved settings, profiles, presets, and shortcuts. Active tasks will stop.':'Удалить сохранённые настройки, профили, пресеты и сочетания клавиш. Активные задачи будут остановлены.',
    'Hard reset app':'Полный сброс','Reset everything?':'Сбросить всё?','This cannot be undone.':'Это действие нельзя отменить.',
    'Cancel':'Отмена','Yes, reset':'Да, сбросить','AutoMate – Browser Automation':'AutoMate – Автоматизация браузера','AutoTabClicker':'AutoMate'

  };
  const reverse = Object.fromEntries(Object.entries(translations).map(([a,b])=>[b,a]));
  let language = 'en';
  const originalText = new WeakMap(), lastText = new WeakMap(), originalAttrs = new WeakMap(), lastAttrs = new WeakMap();
  const translate = value => {
    if(language !== 'ru') return reverse[value] || value;
    return translations[value] || value;
  };
  function localize(root=document) {
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    let node;
    while((node=walker.nextNode())) {
      if(!originalText.has(node) || (lastText.has(node) && node.nodeValue !== lastText.get(node))) originalText.set(node,node.nodeValue);
      const source=originalText.get(node).trim();
      if(!source) continue;
      const leading=originalText.get(node).match(/^\s*/)?.[0]||'';
      const trailing=originalText.get(node).match(/\s*$/)?.[0]||'';
      const value=translate(source);
      const next=leading+value+trailing;
      if(node.nodeValue!==next) node.nodeValue=next;
      lastText.set(node,next);
    }
    const elements=root.nodeType===1?[root,...root.querySelectorAll('*')]:[...root.querySelectorAll('*')];
    for(const el of elements) for(const attr of ['title','aria-label','placeholder','alt']) {
      if(!el.hasAttribute?.(attr)) continue;
      let saved=originalAttrs.get(el); if(!saved){saved={};originalAttrs.set(el,saved);}
      let applied=lastAttrs.get(el); if(!applied){applied={};lastAttrs.set(el,applied);}
      if(saved[attr]===undefined || (applied[attr]!==undefined && el.getAttribute(attr)!==applied[attr])) saved[attr]=el.getAttribute(attr);
      const value=translate(saved[attr]); if(el.getAttribute(attr)!==value) el.setAttribute(attr,value); applied[attr]=value;
    }
    document.documentElement.lang=language==='ru'?'ru':'en';
    const current=document.getElementById('languageCurrent'); if(current) current.textContent=language==='ru'?'Русский':'English';
    const flag=document.getElementById('languageFlag'); if(flag) flag.textContent=language==='ru'?'🇷🇺':'🇺🇸';
  }
  function showPicker() {
    if(document.getElementById('languageBackdrop')) return;
    const backdrop=document.createElement('div');backdrop.className='language-backdrop';backdrop.id='languageBackdrop';
    backdrop.innerHTML='<section class="language-dialog" role="dialog" aria-modal="true" aria-labelledby="languageTitle"><div class="language-dialog-head"><div><h2 id="languageTitle">Language</h2><p>Choose the language for AutoMate.</p></div><button class="language-close" type="button" aria-label="Close dialog">×</button></div><button class="language-option" type="button" data-language="en"><span class="language-flag">🇺🇸</span><span class="language-option-copy"><strong>English</strong><small>English</small></span><span class="language-check"></span></button><button class="language-option" type="button" data-language="ru"><span class="language-flag">🇷🇺</span><span class="language-option-copy"><strong>Русский</strong><small>Русский</small></span><span class="language-check"></span></button></section>';
    document.body.append(backdrop);
    const close=()=>backdrop.remove();
    backdrop.addEventListener('click',e=>{if(e.target===backdrop||e.target.closest('.language-close'))close();});
    backdrop.querySelectorAll('[data-language]').forEach(button=>button.addEventListener('click',async()=>{
      language=button.dataset.language;
      await chrome.storage.local.set({[KEY]:language}).catch(()=>{});
      localize(document); close();
    }));
    backdrop.querySelectorAll('[data-language]').forEach(button=>{button.querySelector('.language-check').textContent=button.dataset.language===language?'✓':'';});
    localize(backdrop);
  }
  async function init() {
    try { const saved=await chrome.storage.local.get(KEY); language=saved[KEY]==='ru'?'ru':'en'; } catch(_) {}
    localize(document);
    const button=document.getElementById('languageToggle');
    if(button) button.addEventListener('click',showPicker);
    const observer=new MutationObserver(records=>{for(const record of records){if(record.type==='childList'){for(const node of record.addedNodes){if(node.nodeType===1||node.nodeType===3)localize(node);}}else if(record.type==='characterData'){localize(record.target.parentElement||document);}}});
    observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true});
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
})();