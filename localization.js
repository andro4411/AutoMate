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

  Object.assign(translations, {
    'Language':'Язык интерфейса','Close dialog':'Закрыть окно','Close help':'Закрыть справку','Close help tab':'Закрыть вкладку справки',
    'Help Center':'Центр справки','Getting started':'Начало работы','Auto Clicker':'Автокликер','Record mouse points':'Запись точек мыши',
    'Smart detection':'Умное обнаружение','Action Recorder':'Запись действий','Key Presser':'Нажатие клавиш','Quick intervals':'Быстрые интервалы',
    'Sequence Builder':'Конструктор последовательностей','Multiple tabs':'Несколько вкладок','Shortcuts & reset':'Сочетания клавиш и сброс',
    'Troubleshooting':'Решение проблем','Privacy & permissions':'Конфиденциальность и разрешения','Works offline · No website required':'Работает офлайн · Сайт не требуется',
    'DOCUMENTATION':'ДОКУМЕНТАЦИЯ','CHROME & EDGE':'CHROME И EDGE','How can we help?':'Чем мы можем помочь?',
    'Everything you need to use AutoMate, explained in one place. Choose a topic or read through the guide.':'Всё необходимое для работы с AutoMate собрано здесь. Выберите тему или прочитайте руководство целиком.',
    'AutoMate is designed for automating actions in selected browser tabs. It does not control your desktop mouse or keyboard outside the browser.':'AutoMate автоматизирует действия в выбранных вкладках браузера. Программа не управляет мышью или клавиатурой рабочего стола за пределами браузера.',
    'BASICS':'ОСНОВЫ','AUTO CLICKER':'АВТОКЛИКЕР','MOUSE COORDINATES':'КООРДИНАТЫ МЫШИ','SMART DETECTION':'УМНОЕ ОБНАРУЖЕНИЕ',
    'ACTION RECORDER':'ЗАПИСЬ ДЕЙСТВИЙ','KEY PRESSER':'НАЖАТИЕ КЛАВИШ','TIMING':'ИНТЕРВАЛЫ','AUTO REFRESH':'АВТООБНОВЛЕНИЕ',
    'SEQUENCE BUILDER':'КОНСТРУКТОР СЦЕНАРИЕВ','MULTI-TAB':'НЕСКОЛЬКО ВКЛАДОК','AUTO SCROLL':'АВТОПРОКРУТКА',
    'SETTINGS':'НАСТРОЙКИ','TROUBLESHOOTING':'РЕШЕНИЕ ПРОБЛЕМ','PRIVACY':'КОНФИДЕНЦИАЛЬНОСТЬ',
    'How do I start an automation?':'Как запустить автоматизацию?',
    'Open a normal website, click the AutoMate icon, choose a mode, configure your settings, and press':'Откройте обычный сайт, нажмите значок AutoMate, выберите режим, настройте параметры и нажмите',
    'Press':'Нажмите','to end the run on that tab.':'чтобы остановить выполнение на этой вкладке.',
    'What does “Exact Tab Only” mean?':'Что означает «Только эта вкладка»?',
    'Actions are sent to the specific tab where you started them. Changing tabs does not intentionally redirect those actions to your newly selected tab.':'Действия выполняются именно во вкладке, где вы запустили автоматизацию. Переключение на другую вкладку не перенаправляет туда текущие действия.',
    'Are there subscriptions or locked features?':'Есть ли подписка или платные функции?',
    'No. Smart detection, Action Recorder, Clicker, Key Presser, Sequence Builder, Auto Scroll, Auto Refresh and Automation Hub are included without a subscription or account.':'Нет. Умное обнаружение, запись действий, кликер, нажатие клавиш, конструктор последовательностей, автопрокрутка, автообновление и центр автоматизации доступны без подписки и регистрации.',
    'What is the difference between Follow Cursor, Fixed Point, and Element?':'Чем отличаются режимы «За курсором», «Фиксированная точка» и «Элемент»?',
    'uses the last mouse position detected inside the page.':'использует последнюю позицию курсора, зафиксированную внутри страницы.',
    'clicks at your chosen X/Y coordinates. Use':'нажимает в выбранных вами координатах X/Y. Используйте',
    'in Follow Cursor or Fixed Point to choose the point directly; a successful selection switches to Fixed Point.':'в режимах «За курсором» или «Фиксированная точка», чтобы выбрать место прямо на странице. После выбора включается режим «Фиксированная точка».',
    'targets a selected webpage element.':'направляет нажатие на выбранный элемент веб-страницы.',
    'Does Follow Cursor track the mouse on my desktop?':'Отслеживает ли режим «За курсором» мышь на рабочем столе?',
    'No. It tracks pointer movement inside the selected webpage. If you switch away, clicks use that tab\'s last captured position.':'Нет. Отслеживается движение указателя внутри выбранной веб-страницы. Если переключиться на другую вкладку, используется последняя зафиксированная позиция.',
    'Why is an element target rejected?':'Почему выбранный элемент отклоняется?',
    'The target must be visible, enabled and reachable by a real click. A covered, clipped, disabled or missing element produces an error instead of silently clicking a different control. The picker supports open shadow roots; its':'Целевой элемент должен быть видимым, активным и доступным для нажатия. Если элемент перекрыт, обрезан, отключён или отсутствует, появится ошибка, а не случайное нажатие по другому элементу. Инструмент выбора поддерживает открытые Shadow DOM; разделитель селекторов',
    'selector separator crosses those roots inside AutoMate.':'позволяет переходить между такими корнями внутри AutoMate.',
    'How do I choose a point without knowing its coordinates?':'Как выбрать точку, не зная её координат?',
    'The extension prepares its debugger connection before capture. Wait for the browser\'s debugging banner and selection prompt, then click the exact place on the webpage. Reopen the popup to inspect numeric X/Y. A successful selection uses Fixed Point; it does not start automation. Esc cancels without replacing the previous point.':'Перед записью расширение подготавливает подключение отладчика. Дождитесь предупреждения браузера и приглашения выбрать точку, затем нажмите нужное место на странице. Откройте Popup снова, чтобы посмотреть координаты X/Y. Выбор точки включает режим «Фиксированная точка», но не запускает автоматизацию. Клавиша Esc отменяет выбор и сохраняет прежнюю точку.',
    'How do I record several clicks as a sequence?':'Как записать несколько нажатий в последовательность?',
    'Open':'Откройте','wait for the prompt and choose each mouse location. Each accepted click appends the next click step automatically; timing gaps may add Wait steps. Select Stop on the recording bar, stop from the popup, or press Esc to save and finish. Existing steps are kept, with a maximum of 40 total steps including waits. Left, middle and right mouse buttons are supported.':'дождитесь приглашения и выберите каждое место мышью. Каждое подтверждённое нажатие автоматически добавляется как следующий шаг; паузы могут записываться отдельными шагами ожидания. Нажмите «Стоп» на панели записи, остановите запись через Popup или нажмите Esc. Уже существующие шаги сохраняются. Всего допускается до 40 шагов, включая ожидания. Поддерживаются левая, средняя и правая кнопки мыши.',
    'Does selecting points perform those clicks on the page?':'Выполняются ли нажатия по странице во время выбора точек?',
    'No. Record points uses a temporary selection surface so chosen clicks do not activate underlying page controls or a canvas game. It captures mouse coordinates and timing, not text, keys or scrolling. Use':'Нет. Режим записи точек использует временный слой выбора, поэтому нажатия не активируют элементы страницы или игрового поля под ним. Записываются координаты мыши и интервалы, но не текст, клавиши или прокрутка. Используйте',
    'for interactive page actions. To change one existing click step, choose':'для записи действий непосредственно на странице. Чтобы изменить уже существующий шаг нажатия, выберите',
    'Why does the debugger banner appear before recording?':'Почему предупреждение отладчика появляется до начала записи?',
    'The browser can change the page\'s available height when its debugging banner appears. Point selection and both recording modes prepare the connection before capturing, so the banner participates in the recorded layout. Coordinates use webpage viewport CSS pixels, not desktop screen coordinates or a canvas\'s internal drawing pixels. The extension does not hide the banner or apply a guessed fixed-height offset.':'После появления предупреждения отладчика браузер может изменить доступную высоту страницы. Перед записью точек и действий расширение заранее устанавливает соединение, поэтому предупреждение учитывается в геометрии страницы. Координаты задаются в CSS-пикселях области просмотра страницы, а не в координатах монитора или внутренних пикселях Canvas. Расширение не скрывает предупреждение и не применяет приблизительную поправку по высоте.',
    'What if the window size or browser zoom changes?':'Что произойдёт, если изменить размер окна или масштаб браузера?',
    'Newly recorded points keep their viewport width and height. Playback waits for stable dimensions and stops with a record-again explanation if they no longer match. Record again after window, zoom, side-panel or page-layout changes. Existing manually entered points remain supported and must be within the page\'s current bounds. A recorded point does not follow a moving game object or verify that a website accepted its click.':'Для новых записанных точек сохраняются ширина и высота области просмотра. Перед воспроизведением программа проверяет размеры и остановит сценарий с просьбой повторить запись, если они изменились. Повторите запись после изменения размера окна, масштаба, боковой панели или макета страницы. Ручной ввод координат также поддерживается, но точка должна находиться в пределах текущей страницы. Записанная точка не отслеживает движущийся игровой объект и не подтверждает, что сайт принял нажатие.',
    'How do I wait for a Continue or Next button?':'Как дождаться появления кнопки Continue или Next?',
    'Choose':'Выберите','enter the button\'s name. Exact text is the default; Contains text matches a longer name containing your phrase. Set how long to wait and press Start. A':'и введите название кнопки. По умолчанию используется точное совпадение; режим «Содержит текст» ищет фразу внутри более длинного названия. Укажите время ожидания и нажмите «Старт». Шаг',
    'sequence step provides the same behavior inside a flow.':'в последовательности выполняет ту же задачу внутри сценария.',
    'What happens if the element moves or is not ready?':'Что произойдёт, если элемент переместился или ещё не готов?',
    'The extension checks the element\'s current position and waits until a unique match is visible, enabled and reachable. A unique offscreen target can be scrolled into view. Stop cancels the wait. If the timeout expires, the task stops with a message.':'Расширение проверяет текущее положение элемента и ждёт, пока единственное совпадение станет видимым, активным и доступным. Если подходящий элемент находится за пределами экрана, страница может прокрутиться к нему. Кнопка «Стоп» отменяет ожидание. По истечении тайм-аута задача останавливается с сообщением.',
    'What if two buttons have the same text?':'Что делать, если две кнопки имеют одинаковый текст?',
    'Smart detect waits rather than choosing an arbitrary match. Use a more specific name or choose':'Умное обнаружение не выбирает случайный вариант. Укажите более точное название или выберите',
    'to identify the intended element. An invalid selector produces an error immediately. Detection uses page information locally; no AI service is involved.':'чтобы указать нужный элемент. Некорректный селектор сразу вызывает ошибку. Поиск использует данные страницы локально, без обращения к ИИ-сервисам.',
    'How do I record actions?':'Как записать действия?',
    'The extension prepares its debugger connection before capture; wait for its prompt after any browser banner appears. The popup closes and a recording bar appears on the selected page. Click controls, enter ordinary text, and scroll. Select':'Перед началом записи расширение подготавливает подключение отладчика. Дождитесь приглашения после появления предупреждения браузера. Popup закроется, а на выбранной странице появится панель записи. Нажимайте элементы, вводите обычный текст и прокручивайте страницу. Нажмите',
    'on that bar, or reopen the popup and stop there. Review the generated steps before playback. Clicks on a canvas retain their actual X/Y point instead of targeting its center. For a mouse-only selection sequence, choose':'на панели или снова откройте Popup и остановите запись там. Перед воспроизведением проверьте созданные шаги. Для нажатий по Canvas сохраняются фактические координаты X/Y, а не центр поля. Для последовательности только из выбранных точек используйте',
    'Will recording replace my current sequence?':'Запись заменит текущую последовательность?',
    'No. Recorded clicks, text, supported control keys, scroll positions and pauses append to your current sequence. The limit is 40 total steps, including existing steps and generated waits. Reorder, edit or remove captured steps and save a profile when ready.':'Нет. Записанные нажатия, текст, поддерживаемые управляющие клавиши, позиции прокрутки и паузы добавляются к текущей последовательности. Общий предел — 40 шагов, включая уже существующие и автоматически созданные ожидания. Вы можете менять порядок, редактировать и удалять шаги, а затем сохранить профиль.',
    'Does recording continue across navigation?':'Продолжается ли запись после перехода на другую страницу?',
    'Recording covers the chosen top-level page and supported open shadow roots. Navigation ends recording and keeps the actions already saved so they can be reviewed. It does not record other tabs, desktop applications or a multi-page workflow.':'Запись охватывает выбранную основную страницу и поддерживаемые открытые Shadow DOM. При переходе на другую страницу запись завершается, а уже сохранённые действия остаются доступными для проверки. Другие вкладки, программы рабочего стола и многостраничные сценарии не записываются.',
    'What text is recorded?':'Какой текст записывается?',
    'Ordinary editable text can become a Text step. Recognized password, file-upload, payment and one-time-code fields are excluded. Other ordinary fields may still contain personal information. Inspect the captured text before saving a profile. Recordings remain in this browser\'s extension storage; no recording service receives them.':'Обычный редактируемый текст может стать шагом «Текст». Распознанные поля паролей, загрузки файлов, оплаты и одноразовых кодов исключаются. Другие поля могут содержать личную информацию, поэтому проверьте запись перед сохранением профиля. Записи хранятся в локальном хранилище расширения этого браузера и не отправляются стороннему сервису записи.',
    'Can I press a key repeatedly at a custom speed?':'Можно ли повторять нажатие клавиши с заданной скоростью?',
    'Yes. Record or choose a key, set the interval, and select whether the run continues until stopped or ends after a fixed count.':'Да. Запишите или выберите клавишу, задайте интервал и укажите, должна ли работа продолжаться до остановки или завершиться после заданного числа нажатий.',
    'Does Hold down need a repeat interval?':'Нужен ли интервал для режима «Удерживать»?',
    'No. Hold down can use a zero interval because the key stays pressed until the run stops. Priority keys require Tap mode. Repeated taps and clicks use a minimum interval of 10 milliseconds. Stop releases keys held by the extension.':'Нет. В режиме «Удерживать» интервал может быть равен нулю, поскольку клавиша остаётся нажатой до остановки. Для приоритетных клавиш требуется режим «Нажатие». Минимальный интервал повторных нажатий клавиш и мыши — 10 миллисекунд. При остановке расширение отпускает удерживаемые клавиши.',
    'How do Second Key and Third Key work?':'Как работают вторая и третья клавиши?',
    'These additional keys use their own timers. During a priority-key burst, the primary key pauses so the extra key can finish its configured number of presses. The primary key then resumes.':'Для дополнительных клавиш используются отдельные таймеры. Во время приоритетной серии основная клавиша приостанавливается, пока дополнительная не выполнит заданное число нажатий. После этого основная клавиша продолжает работу.',
    'How do the 10 ms, 50 ms, 100 ms, 300 ms, 1 s and Custom buttons work?':'Как работают кнопки 10 мс, 50 мс, 100 мс, 300 мс, 1 с и «Свой интервал»?',
    'In':'В режимах','select a preset to set the main repeat interval.':'выберите готовое значение, чтобы задать основной интервал повторения.',
    'Choose Custom to expand the hours, minutes, seconds and milliseconds fields. Opening Custom alone does not change the duration.':'Нажмите «Свой интервал», чтобы открыть поля часов, минут, секунд и миллисекунд. Само открытие этого режима не меняет длительность.',
    'What happens to an interval I already saved?':'Что произойдёт с ранее сохранённым интервалом?',
    'Existing durations are preserved. A value that does not match a preset opens as Custom so you can inspect and edit it. Hold down continues to allow zero interval. Priority-key schedules and Auto Refresh timing keep their own controls.':'Сохранённые значения остаются без изменений. Если значение не совпадает с готовыми вариантами, откроется режим «Свой интервал», где его можно посмотреть и изменить. Для режима «Удерживать» по-прежнему допускается нулевой интервал. Расписание приоритетных клавиш и автообновление настраиваются отдельно.',
    'How do I reload a page automatically?':'Как автоматически перезагружать страницу?',
    'Open the extension on the HTTP/HTTPS page you want to refresh, select':'Откройте расширение на нужной странице HTTP/HTTPS, выберите',
    'choose an interval in seconds and press':'задайте интервал в секундах и нажмите',
    'Use a fixed interval or enable random timing between your chosen lower and upper bounds. Select':'Можно задать постоянный интервал или включить случайную задержку в выбранном диапазоне. Выберите',
    'When does the first refresh happen?':'Когда произойдёт первая перезагрузка?',
    'Start first waits for the configured delay; it does not reload immediately. The default is':'Сначала программа ждёт заданную задержку, а не перезагружает страницу сразу. Значение по умолчанию —',
    'and delays can range from':'Допустимый диапазон задержки — от',
    'After a reload, the next interval begins when that page has finished loading. A page that does not finish loading within 60 seconds stops the task with an explanation.':'После перезагрузки следующий интервал начинается только после полной загрузки страницы. Если страница не загрузится за 60 секунд, задача остановится с пояснением.',
    'What do the countdown and counter mean?':'Что означают обратный отсчёт и счётчик?',
    'The countdown shows the delay before the next scheduled refresh; loading has its own waiting state. The counter records reload commands accepted by the browser, not proof that the website returned a particular result. A fixed-count run waits for the last load to finish before completing.':'Обратный отсчёт показывает время до следующей запланированной перезагрузки; загрузка страницы отображается отдельно. Счётчик учитывает команды перезагрузки, принятые браузером, но не подтверждает содержимое загруженного сайта. При фиксированном количестве программа дождётся завершения последней загрузки.',
    'Can I use other tabs and stop refreshing?':'Можно ли работать с другими вкладками и остановить автообновление?',
    'Yes. Refreshes stay assigned to the chosen tab without activating or focusing it. Each tab has separate settings and Stop state. Stop cancels future refreshes and interrupts its own page load if it is still running. It cannot undo the reload request already sent to the browser. If you navigate to another page, the refresher stops without aborting that new page\'s load. Reloading can reset unsaved form input or other page state.':'Да. Перезагрузка остаётся привязанной к выбранной вкладке и не активирует её. У каждой вкладки свои настройки и состояние остановки. Команда «Стоп» отменяет будущие перезагрузки и прерывает текущую загрузку этой вкладки, если она ещё выполняется. Уже отправленную браузеру команду отменить нельзя. При переходе на другую страницу автообновление остановится и не будет прерывать загрузку новой страницы. Перезагрузка может удалить несохранённые данные формы и другое состояние страницы.',
    'Will refreshing continue after navigation or restart?':'Продолжится ли автообновление после перехода или перезапуска?',
    'Auto Refresh keeps its own expected reloads. Visiting another page between refreshes, changing to another origin, closing the tab or losing the debugger connection interrupts it. After a browser or extension-worker restart, review the page and start again yourself; interrupted refresh timers are not replayed automatically.':'Автообновление отслеживает только собственные запланированные перезагрузки. Переход на другую страницу между перезагрузками, смена домена, закрытие вкладки или потеря соединения с отладчиком прерывают задачу. После перезапуска браузера или фонового процесса расширения проверьте страницу и запустите задачу снова. Прерванные таймеры автоматически не восстанавливаются.',
    'How do I combine recorded and manual steps?':'Как объединить записанные и добавленные вручную шаги?',
    'Choose Sequence and use':'Выберите «Последовательность» и используйте',
    'for interactive page actions or':'для записи действий на странице или',
    'for mouse locations, or add':'для записи координат мыши. Также можно добавить шаги',
    'steps. Set each step\'s target and timing. Drag a step or use its up and down buttons to change the order. A sequence supports up to 40 steps.':'. Для каждого шага задайте цель и время. Перетаскивайте шаги или используйте кнопки вверх и вниз, чтобы изменить порядок. Последовательность поддерживает до 40 шагов.',
    'Can I save and repeat a sequence?':'Можно ли сохранить и повторять последовательность?',
    'Run it once, choose a fixed cycle count, or repeat until stopped. The delay between cycles applies when another cycle follows. Enter a profile name and select':'Запустите её один раз, задайте фиксированное число циклов или повторяйте до остановки. Задержка между циклами применяется, если запланирован следующий цикл. Введите имя профиля и нажмите',
    'to keep a sequence in this browser. Select a saved profile and press':'чтобы сохранить последовательность в этом браузере. Выберите сохранённый профиль и нажмите',
    'to edit or run it again.':'чтобы снова изменить или запустить его.',
    'How do I enter a whole sentence?':'Как ввести целое предложение?',
    'Add a':'Добавьте шаг',
    'step and choose its target field. Text steps support strings, including Unicode and multiline text. Choose whether to replace the existing field content. A':'и выберите целевое поле. Шаги текста поддерживают Unicode и несколько строк. Можно указать, нужно ли заменить существующее содержимое поля. Шаг',
    'step continues to send one recorded key and its modifiers. Sensitive or non-editable targets are rejected.':'отправляет одну записанную клавишу и её модификаторы. Конфиденциальные и нередактируемые поля отклоняются.',
    'How do recorded scroll steps work?':'Как работают записанные шаги прокрутки?',
    'A Scroll step restores an absolute horizontal and vertical position on the page or a selected scrollable element. Edit its coordinates or selector when adapting a recording to another page layout.':'Шаг прокрутки восстанавливает абсолютное положение по горизонтали и вертикали на странице или выбранном прокручиваемом элементе. При адаптации записи к другому макету страницы измените координаты или селектор.',
    'Can one tab press C while another presses X?':'Может ли одна вкладка нажимать C, а другая — X?',
    'Yes. Start the first automation in Tab A, switch to Tab B, and create a different one. Their settings and running status are independent.':'Да. Запустите первую автоматизацию во вкладке A, перейдите во вкладку B и создайте другую. Настройки и состояние выполнения у них независимые.',
    'Can I mix Clicker, Key Presser, Auto Scroll and Auto Refresh across tabs?':'Можно ли использовать кликер, клавиши, автопрокрутку и автообновление в разных вкладках?',
    'Yes. Different tabs can run different modes. Each tab has its own Start/Stop control. A tab\'s webpage may still limit how it reacts to synthetic input in the background.':'Да. В разных вкладках могут работать разные режимы. У каждой вкладки есть собственное управление запуском и остановкой. При этом сама веб-страница может ограничивать реакцию на синтетические события ввода в фоновом режиме.',
    'What can Auto Scroll do?':'Что умеет автопрокрутка?',
    'Auto Scroll supports scroll direction, interval, number of wheel steps, optional randomized timing, start delay, fixed stop count, and saved presets.':'Автопрокрутка поддерживает выбор направления, интервала, количества шагов колеса, случайных задержек, задержки перед запуском, фиксированного числа прокруток и сохранённых пресетов.',
    'What is Smooth Random Scrolling?':'Что такое плавная случайная прокрутка?',
    'It scrolls smoothly with changing movement distances and pauses, then reverses at the top or bottom of the page. Choose':'Страница прокручивается плавно, с меняющейся длиной движения и паузами, а при достижении верха или низа направление меняется. Выберите режим',
    'to control the pace.':'чтобы настроить скорость.',
    'Will scrolling keep me shown as online or active?':'Будет ли прокрутка показывать меня в сети или активным?',
    'Not necessarily. AutoMate scrolls a webpage; it does not guarantee that a website, work platform, or operating system will treat that as user activity.':'Не обязательно. AutoMate прокручивает веб-страницу, но не гарантирует, что сайт, рабочая платформа или операционная система сочтут это активностью пользователя.',
    'Where do I change shortcut keys?':'Где изменить сочетания клавиш?',
    'Open Settings in the extension footer. Custom shortcuts set there apply while the popup is focused. Browser-level extension shortcuts can be managed in the browser\'s extensions shortcut settings.':'Откройте «Настройки» в нижней части расширения. Пользовательские сочетания действуют, пока Popup находится в фокусе. Сочетания браузерного уровня настраиваются в разделе сочетаний клавиш расширений браузера.',
    'What are the default shortcuts?':'Какие сочетания клавиш используются по умолчанию?',
    'starts or stops the selected tab;':'запускает или останавливает выбранную вкладку;',
    'stops it. A shortcut may already be used by your browser or operating system. Check the browser\'s shortcut settings if it does not work. These shortcuts are not an emergency stop for every running tab.':'останавливает её. Сочетание может быть занято браузером или операционной системой. Если оно не работает, проверьте настройки горячих клавиш браузера. Эти сочетания не являются аварийной остановкой всех работающих вкладок.',
    'What does Save as default do?':'Что делает команда «Сохранить по умолчанию»?',
    'It saves the current configuration as a starting template for tabs that do not already have their own settings. Sequence profiles and Auto Scroll presets are saved separately in this browser.':'Она сохраняет текущую конфигурацию как начальный шаблон для вкладок, у которых ещё нет собственных настроек. Профили последовательностей и пресеты автопрокрутки сохраняются отдельно в этом браузере.',
    'What does Hard Reset do?':'Что делает полный сброс?',
    'to stop active automations and recordings, clear saved configuration, profiles, presets, theme and shortcut preferences, and reload the extension. This cannot be undone.':'чтобы остановить активные автоматизации и записи, удалить сохранённые конфигурации, профили, пресеты, тему и сочетания клавиш, а затем перезагрузить расширение. Это действие нельзя отменить.',
    'Why does a page or browser game ignore clicks or key presses?':'Почему сайт или браузерная игра не реагирует на нажатия мыши или клавиш?',
    'Some websites and games do not respond to synthetic input events, or require a particular input focus. First test on a regular webpage. You can also adjust your interval or target, but compatibility is not guaranteed.':'Некоторые сайты и игры не реагируют на синтетические события ввода или требуют определённого элемента в фокусе. Сначала проверьте работу на обычной веб-странице. Можно изменить интервал или цель, но совместимость не гарантируется.',
    'Why did my task stop after navigation?':'Почему задача остановилась после перехода на другую страницу?',
    'Unexpected navigation can stop the affected automation. Auto Refresh retains the reloads it requests itself, while unrelated navigation interrupts it. Open the extension again on the target tab and restart deliberately when needed.':'Неожиданный переход может остановить соответствующую автоматизацию. Автообновление отслеживает собственные перезагрузки, а посторонняя навигация прерывает его. При необходимости снова откройте расширение на нужной вкладке и запустите задачу вручную.',
    'Why does the browser show a debugging banner?':'Почему браузер показывает предупреждение об отладке?',
    'AutoMate uses the browser\'s':'AutoMate использует API',
    'API for mouse, keyboard and wheel input, selected-tab Auto Refresh reloads, workflow checks and opted-in screenshot checkpoints. The browser may display a banner while it is attached, including before point selection and recording so captured coordinates use the prepared page layout. Opening another debugger or dismissing the connection can stop the run. The extension does not hide the banner.':'браузера для ввода мышью, клавиатурой и колесом, перезагрузки выбранной вкладки, проверок сценариев и разрешённых снимков контрольных точек. Пока подключение активно, браузер может показывать предупреждение, в том числе до выбора точки и начала записи, чтобы координаты соответствовали подготовленному макету страницы. Подключение другого отладчика или отключение текущего может остановить задачу. Расширение не скрывает предупреждение.',
    'Which pages cannot be automated?':'Какие страницы нельзя автоматизировать?',
    'Browser settings pages, extension stores and other protected pages are restricted by Chrome or Edge. Open a regular HTTP or HTTPS website. Elements inside cross-origin frames, closed shadow roots or custom canvases may need a fixed-point target instead of an element selector.':'Страницы настроек браузера, магазины расширений и другие защищённые страницы ограничены Chrome или Edge. Откройте обычный сайт HTTP или HTTPS. Для элементов внутри фреймов другого источника, закрытых Shadow DOM или нестандартных Canvas может потребоваться фиксированная точка вместо CSS-селектора.',
    'Will tasks survive a browser restart or computer sleep?':'Продолжат ли задачи работу после перезапуска браузера или перехода компьютера в спящий режим?',
    'No persistent scheduling is provided. Closing a tab, restarting the browser or extension worker, losing the debugger connection or putting the device to sleep can interrupt a run, including Auto Refresh. Review the target page and start again when you return. Timing can vary with browser load and website behavior.':'Постоянное фоновое расписание не поддерживается. Закрытие вкладки, перезапуск браузера или фонового процесса расширения, потеря соединения с отладчиком или переход устройства в спящий режим могут прервать задачу, включая автообновление. После возвращения проверьте целевую страницу и запустите задачу снова. Точность интервалов зависит от нагрузки браузера и поведения сайта.',
    'Where are my settings stored?':'Где хранятся мои настройки?',
    'Defaults, sequence profiles, scroll presets, theme and custom popup shortcuts are saved in this browser\'s local extension storage. Profiles can include recorded input text, selectors, scroll positions and mouse X/Y with capture viewport dimensions. Per-tab configuration and recording drafts use session storage. They are not synced by this extension to an external account. Hard reset clears the extension\'s saved data; uninstalling removes its browser-managed storage.':'Настройки по умолчанию, профили последовательностей, пресеты прокрутки, тема и пользовательские сочетания Popup сохраняются в локальном хранилище расширения этого браузера. Профили могут содержать записанный текст, селекторы, позиции прокрутки и координаты мыши X/Y вместе с размерами области просмотра. Настройки вкладок и черновики записи хранятся в сессионном хранилище. Расширение не синхронизирует их с внешней учётной записью. Полный сброс очищает сохранённые данные расширения; удаление расширения удаляет управляемое браузером хранилище.',
    'Does AutoMate send analytics or page content to a server?':'Отправляет ли AutoMate аналитику или содержимое страниц на сервер?',
    'The packaged extension contains no analytics, advertising, account system or remote script loader. Automation runs in the browser. Page titles, addresses, selected element details and pointer coordinates are accessed as needed for the selected task. Smart detection reads target text or selectors; Action Recorder captures the actions and ordinary text the user chooses to record. Opening a store listing sends a normal browser request to that store. Actions you automate on a website may cause that website to send or save data under its own policies.':'В состав расширения не входят аналитика, реклама, система учётных записей или загрузчик удалённых скриптов. Автоматизация выполняется в браузере. Заголовки и адреса страниц, сведения о выбранных элементах и координаты указателя используются только по мере необходимости для выбранной задачи. Умное обнаружение читает текст цели или селекторы; запись действий сохраняет действия и обычный текст, который пользователь решил записать. Открытие страницы расширения в магазине отправляет обычный запрос этому магазину. Автоматизированные действия на сайте могут приводить к отправке или сохранению данных самим сайтом в соответствии с его правилами.',
    'Why are permissions required?':'Зачем расширению нужны разрешения?',
    'grants temporary access to the page you choose, including its title and address, after you interact with the extension.':'предоставляет временный доступ к выбранной вами странице, включая её заголовок и адрес, после взаимодействия с расширением.',
    'supports on-demand element picking, pointer tracking and action recording.':'обеспечивает выбор элементов по запросу, отслеживание указателя и запись действий.',
    'sends input events, reloads the chosen tab, resolves targets and performs approved workflow checks/capture.':'отправляет события ввода, перезагружает выбранную вкладку, определяет цели и выполняет разрешённые проверки сценариев и захват контрольных точек.',
    'saves preferences and profiles.':'сохраняет настройки и профили.',
    'The broader':'Более широкое разрешение',
    'permission was removed in 2.13; version 2.16.1 adds no permissions. No browsing-history permission, always-on content script or blanket host permission is declared.':'было удалено в версии 2.13; версия 2.16.1 не добавляет новых разрешений. Расширение не запрашивает доступ к истории браузера, постоянно работающий скрипт содержимого или общий доступ ко всем сайтам.',
    'AutoMate · Help included in the extension':'AutoMate · Справка встроена в расширение','Different Tabs. Different Actions.':'Разные вкладки. Разные действия.',
    'Overview':'Обзор','Workflows':'Сценарии','Templates':'Шаблоны','Run History':'История запусков','Selected tab':'Выбранная вкладка',
    'Tab ID':'ID вкладки','Choose an available tab':'Выбрать доступную вкладку','Available tabs…':'Доступные вкладки…',
    'Open from the extension':'Откройте из расширения','Open AutoMate on the webpage first to grant access. Runs stay assigned to that tab.':'Сначала откройте AutoMate на веб-странице, чтобы предоставить доступ. Запуски остаются привязаны к этой вкладке.',
    'Local by design':'Локальная работа','Different Tabs. Different Actions.':'Разные вкладки. Разные действия.',
    'Workspace':'Рабочая область','All features available':'Все функции доступны','Switch to dark theme':'Включить тёмную тему','Switch to light theme':'Включить светлую тему',
    'Help ↗':'Справка ↗','Main navigation':'Главная навигация','Skip to workspace':'Перейти к рабочей области',
    'Opening your workspace…':'Открываем рабочую область…','Loading local workflows and diagnostics.':'Загружаем локальные сценарии и диагностику.',
    'Workflows and diagnostics stay in this browser.':'Сценарии и диагностика остаются в этом браузере.',
    'Smart Watchdog':'Умный контроль выполнения','Verify outcomes and pause when a step needs attention.':'Проверяет результат и приостанавливает сценарий, если требуется вмешательство.',
    'Enable Smart Watchdog':'Включить умный контроль','Dispatched input alone does not prove success.':'Отправка команды сама по себе не подтверждает успешный результат.',
    'Allow screenshot checkpoints':'Разрешить снимки контрольных точек','Visible page content is captured only when global screenshot capability is enabled.':'Видимое содержимое страницы захватывается только при включённой общей функции снимков.',
    'Screenshot capability is currently off in Hub Settings.':'Функция снимков сейчас отключена в настройках Центра автоматизации.',
    'Checkpoints are local. Avoid personal, account, payment and private-message pages.':'Контрольные точки хранятся локально. Не используйте личные страницы, аккаунты, платежи и личные сообщения.',
    'Repeat settings':'Параметры повторения','Cycles':'Циклы','Between cycles (ms)':'Между циклами (мс)',
    'Existing automation':'Текущая автоматизация','Bring the selected tab’s Clicker, Key Presser, Scroll, Refresh or recorded sequence into this builder.':'Импортируйте в конструктор настройки кликера, нажатия клавиш, прокрутки, автообновления или записанную последовательность выбранной вкладки.',
    'Import selected tab setup':'Импортировать настройки выбранной вкладки','Reusable template':'Повторно используемый шаблон','Keep this configuration as a template for future workflows.':'Сохраните эту конфигурацию как шаблон для будущих сценариев.',
    'Save as Template':'Сохранить как шаблон','Auto Refresh configuration':'Настройки автообновления',
    'Reload the selected tab at a fixed or random interval. The first refresh waits for the chosen interval.':'Перезагружает выбранную вкладку через постоянный или случайный интервал. Перед первой перезагрузкой выдерживается заданная задержка.',
    'Random interval':'Случайный интервал','Minimum interval (seconds)':'Минимальный интервал (секунды)','Maximum interval (seconds)':'Максимальный интервал (секунды)',
    'Refresh every (seconds)':'Обновлять каждые (секунды)','Intervals start at one second. Refreshing may discard unsaved page changes. The refresh count does not verify the contents returned by the website.':'Интервал автообновления задаётся в секундах и начинается с одной секунды. Перезагрузка может удалить несохранённые изменения страницы. Счётчик не проверяет содержимое, которое вернул сайт.',
    'Click configuration':'Настройки кликов','Key configuration':'Настройки клавиш','Scroll configuration':'Настройки прокрутки',
    'Repeat count':'Количество повторов','Physical key code':'Физический код клавиши','Second key code':'Код второй клавиши','Second interval seconds':'Интервал второй клавиши (секунды)',
    'Direction':'Направление','Wheel steps':'Шаги колеса','Interval (ms)':'Интервал (мс)','Stop condition':'Условие остановки',
    'Wait duration (ms)':'Длительность ожидания (мс)','Detection timeout (ms)':'Тайм-аут обнаружения (мс)',
    'Verification timeout (ms)':'Тайм-аут проверки (мс)','Check every (ms)':'Проверять каждые (мс)','Retry delay (ms)':'Задержка повтора (мс)',
    'Delay after action (ms)':'Задержка после действия (мс)','Timeout, recovery and checkpoints':'Тайм-аут, восстановление и контрольные точки',
    'Pause workflow':'Приостановить сценарий','Stop workflow':'Остановить сценарий','Retry eligible step':'Повторить допустимый шаг',
    'Skip step':'Пропустить шаг','Request intervention':'Запросить вмешательство','Sensitive actions are never automatically retried. Pause is the default when the outcome is uncertain.':'Чувствительные действия никогда не повторяются автоматически. Если результат неизвестен, по умолчанию сценарий приостанавливается.',
    'No run selected':'Запуск не выбран','Run the workflow to see its checkpoint statuses.':'Запустите сценарий, чтобы увидеть состояния контрольных точек.',
    'Screenshot checkpoints':'Снимки контрольных точек','Compare images':'Сравнить изображения','Manual checkpoint':'Создать контрольную точку вручную',
    'Images stay in this browser. Visual changes alone are not proof that a step succeeded.':'Изображения остаются в этом браузере. Одни лишь визуальные изменения не доказывают успешное выполнение шага.',
    'Enable screenshot capability in Settings and opt in for the workflow, then choose checkpoint phases on its steps.':'Включите снимки в настройках, разрешите их для сценария и выберите этапы контрольных точек в шагах.',
    'Diagnostic report':'Диагностический отчёт','Export JSON':'Экспорт JSON','Reports contain execution metadata and explanations. Recorded field contents and screenshots are not embedded in the report.':'Отчёты содержат метаданные выполнения и пояснения. Записанное содержимое полей и снимки экрана в отчёт не включаются.',
    'Recovery history':'История восстановления','Recovery decisions':'Решения по восстановлению','No target replacements were recorded.':'Замены целей не записывались.',
    'Highlight':'Подсветить','Try Once':'Попробовать один раз','Replace Target':'Заменить цель','Ignore suggestion':'Игнорировать предложение',
    'Restore original target':'Восстановить исходную цель','Several candidates are plausible. Scores are similarity estimates, not verified outcomes.':'Подходят несколько вариантов. Оценки показывают сходство, а не подтверждённую работоспособность.',
    'No replacement is clicked or saved automatically.':'Ни один вариант не нажимается и не сохраняется автоматически.',
    'The original target is unavailable. Review these proposals before continuing.':'Исходная цель недоступна. Проверьте предложенные варианты перед продолжением.',
    'No checkpoint for this step. Capture must be enabled explicitly.':'Для этого шага нет контрольной точки. Захват необходимо включить отдельно.',
    'No screenshots retained':'Снимки не сохранены','No diagnostic report yet':'Диагностического отчёта пока нет',
    'Run this workflow to collect timing, outcomes and diagnostic details.':'Запустите этот сценарий, чтобы собрать данные о времени, результатах и диагностике.',
    'Started':'Начато','Finished':'Завершено','Reason':'Причина','Not finished':'Не завершено',
    'Click target':'Цель нажатия','Primary key':'Основная клавиша','Secondary priority key':'Дополнительная приоритетная клавиша',
    'Primary interval (ms)':'Интервал основной клавиши (мс)','Priority trigger interval (ms)':'Интервал запуска приоритетной клавиши (мс)',
    'Continue until stopped':'Продолжать до остановки','Maximum duration (ms)':'Максимальная длительность (мс)',
    'Stop when this element is visible (optional)':'Остановить, когда элемент станет видимым (необязательно)',
    'Selected tab IDs, separated by commas':'ID выбранных вкладок через запятую','Use only tabs you intend to automate. Each keeps independent state and Stop controls.':'Указывайте только вкладки, которые хотите автоматизировать. У каждой будет собственное состояние и управление остановкой.',
    'Target CSS selector':'CSS-селектор цели','Target CSS selector (empty = focused field)':'CSS-селектор цели (пусто — поле в фокусе)',
    'Button text':'Текст кнопки','Text match':'Совпадение текста','Exact':'Точное','Contains':'Содержит',
    'This action can change sensitive account, payment or other important data':'Это действие может изменить важные данные аккаунта, платежей или другие чувствительные данные',
    'This step is safe to retry automatically after an uncertain result':'Этот шаг безопасно повторить автоматически при неопределённом результате',
    'Sensitive actions are never automatically retried. Pause is the default when the outcome is uncertain.':'Чувствительные действия никогда не повторяются автоматически. Если результат неизвестен, по умолчанию сценарий приостанавливается.'
  });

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
    
  }
  function showPicker() {
    if(document.getElementById('languageBackdrop')) return;
    const backdrop=document.createElement('div');backdrop.className='language-backdrop';backdrop.id='languageBackdrop';
    backdrop.innerHTML='<section class="language-dialog" role="dialog" aria-modal="true" aria-labelledby="languageTitle"><div class="language-dialog-head"><div><h2 id="languageTitle">Language</h2><p>Choose the language for AutoMate.</p></div><button class="language-close" type="button" aria-label="Close dialog">×</button></div><button class="language-option" type="button" data-language="en"><span class="language-option-copy"><strong>English</strong><small>English</small></span><span class="language-check"></span></button><button class="language-option" type="button" data-language="ru"><span class="language-option-copy"><strong>Русский</strong><small>Русский</small></span><span class="language-check"></span></button></section>';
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