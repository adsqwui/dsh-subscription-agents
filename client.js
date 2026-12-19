window.__ModuleLoader__.load({
  id: 'dsh-subscription-agents',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState, useId } = React;
    const NS = 'subscriptionAgents';
    const PANEL = 'subscription-agents';
    const providers = { codex: 'Codex', claude: 'Claude Code' };
    const signInHosts = {
      codex: new Set(['auth.openai.com', 'login.openai.com']),
      claude: new Set(['claude.ai', 'console.anthropic.com', 'platform.claude.com']),
    };
    const ru = {
      all:'Все', busy:'В работе', off:'Выключены', on:'Включены', switchedOff:'Выключен',
      search:'Поиск аккаунта', more:'Настройки аккаунта', noMatches:'Нет подходящих аккаунтов',
      clearFilters:'Сбросить фильтры', accessInfo:'Доступ к проекту', models:'Модели', paused:'Лимит исчерпан',
      summary:'Делегирование включено: {count} из {total}', checking:'Проверка',
      effort_low:'Низкое', effort_medium:'Среднее', effort_high:'Высокое', effort_xhigh:'Очень высокое',
      effortAuto:'Авто',
      effortLabel: 'Уровень усилия', effortError: 'Не удалось сохранить уровень усилия.',
      panel: 'Агенты по подписке', title: 'Агенты по подписке',
      intro: 'Подключите Codex и Claude Code как полноценных агентов проекта с отдельными дочерними чатами.',
      privacy: 'CLI-агенты работают в папке проекта: могут читать и изменять файлы и выполнять команды в пределах настроенных разрешений. Переписка и действия видны в дочернем чате.',
      add: 'Добавить аккаунт', addTitle: 'Новый аккаунт', addHelp: 'Новый аккаунт выключен. Сначала войдите в него, затем разрешите делегирование.',
      refreshAll: 'Обновить лимиты', refresh: 'Обновить', verifySignIn: 'Проверить вход', retry: 'Повторить загрузку',
      provider: 'Провайдер', name: 'Название (необязательно)', editName: 'Название', nameHint: 'Например: Личный аккаунт',
      noCli: 'CLI не найден', noProviders: 'Установите Codex CLI или Claude Code на компьютере, где запущен DSH.',
      accounts: 'Аккаунты', loading: 'Загрузка аккаунтов…', empty: 'Аккаунтов пока нет', emptyHelp: 'Добавьте аккаунт и войдите в него в браузере на компьютере с DSH.',
      listError: 'Не удалось загрузить аккаунты.', staleList: 'Не удалось обновить список. Показаны последние полученные данные.',
      requestError: 'Не удалось связаться с DSH.', invalidResponse: 'Сервер вернул неожиданный ответ.', sessionError: 'Откройте или обновите авторизованную страницу DSH.',
      unknown: 'Статус неизвестен', new: 'Нужен вход', loginStatus: 'Ожидает входа', ready: 'Готов', error: 'Требует внимания',
      login: 'Войти', loginAgain: 'Войти заново', stop: 'Отменить вход', loginHelp: 'Завершите вход в системном браузере на компьютере с DSH. Статус обновится здесь.', openSignIn: 'Открыть страницу входа', delegating: 'Агент выполняет поручение…',
      test: 'Проверить', rename: 'Переименовать', remove: 'Удалить', save: 'Сохранить', close: 'Отмена',
      enabled: 'Делегирование разрешено', disabled: 'Делегирование выключено', switchLabel: 'Разрешить делегирование', gate: 'Перед включением пройдите проверку аккаунта: нажмите «Проверить».',
      confirmEnable: 'Разрешить делегирование этому аккаунту?', enableHelp: 'Агент получает доступ к проекту и может отправлять содержимое прочитанных файлов своему провайдеру. Сейчас запуск доступен только из сессии DSH с полным доступом. В этом режиме CLI может выполнять команды и изменять файлы за пределами проекта без дополнительного подтверждения. Включайте только для доверенных проектов.', enable: 'Разрешить',
      confirmRemove: 'Удалить аккаунт из плагина?', removeHelp: 'Плагин удалит аккаунт из списка и завершит его сеанс CLI, если он был подключён.',
      footer: 'Лимиты агентов', left: 'осталось {percent}%', usageCaveat: 'Claude Code сообщает о лимитах не при каждой проверке. Здесь показаны последние доступные данные.',
      usage: 'Лимиты подписки', usageUnknown: 'Нет данных о лимитах', usageStale: 'Данные могли устареть', lastUpdated: 'Обновлено: {date}', lastChecked: 'Проверено: {date}',
      period: 'Лимит', fiveHour: 'Пятичасовой лимит', weekly: 'Недельный лимит', untilReset: 'До сброса: {duration}', resetPending: 'Ожидается обновление лимита', dayUnit: 'дн.', hourUnit: 'ч', minuteUnit: 'мин', underMinute: 'меньше минуты', durationReset: 'Сброс: {date}', resetUnknown: 'Сброс неизвестен',
      adding: 'Добавление…', launching: 'Запуск входа…', cancelling: 'Отмена входа…', refreshing: 'Обновление лимитов…', testing: 'Проверка аккаунта…',
      saving: 'Сохранение…', removing: 'Удаление…', working: 'Операция выполняется…',
      added: 'Аккаунт добавлен. Теперь можно войти.', launched: 'Запрошен вход. Проверьте системный браузер на компьютере с DSH.',
      cancelled: 'Вход отменён.', refreshed: 'Запрошено обновление лимитов.', tested: 'Проверка запущена. Результат появится в карточке аккаунта.',
      taskAgents: 'Агенты этой задачи', parentChat: 'Основной чат', childChat: 'Дочерний чат', nativeChat: 'Открыть обычный чат агента', runningChild: 'Работает', idleChild: 'Неактивен', completedChild: 'Завершён', waitingChild: 'Ожидает решения', childLoadError: 'Не удалось обновить список агентов.', refreshChildren: 'Обновить список агентов',
      saved: 'Название сохранено.', switched: 'Настройка делегирования сохранена.', removed: 'Аккаунт удалён.',
    };
    const en = {
      all:'All', busy:'Working', off:'Disabled', on:'Enabled', switchedOff:'Disabled',
      search:'Search accounts', more:'Account settings', noMatches:'No matching accounts',
      clearFilters:'Clear filters', accessInfo:'Project access', models:'Models', paused:'Limit reached',
      summary:'Delegation enabled: {count} of {total}', checking:'Checking',
      effort_low:'Low', effort_medium:'Medium', effort_high:'High', effort_xhigh:'XHigh',
      effortAuto:'Auto',
      effortLabel: 'Reasoning effort', effortError: 'Could not save reasoning effort.',
      panel: 'Subscription agents', title: 'Subscription agents',
      intro: 'Connect Codex and Claude Code as full project agents with their own child conversations.',
      privacy: 'CLI agents work in the project directory: they can read and edit files and run commands within configured permissions. Their conversation and activity appear in the child chat.',
      add: 'Add account', addTitle: 'New account', addHelp: 'The new account starts disabled. Sign in first, then allow delegation.',
      refreshAll: 'Refresh limits', refresh: 'Refresh', verifySignIn: 'Check sign-in', retry: 'Retry loading',
      provider: 'Provider', name: 'Name (optional)', editName: 'Name', nameHint: 'For example: Personal account',
      noCli: 'CLI not found', noProviders: 'Install Codex CLI or Claude Code on the computer running DSH.',
      accounts: 'Accounts', loading: 'Loading accounts…', empty: 'No accounts yet', emptyHelp: 'Add an account and sign in using the browser on the computer running DSH.',
      listError: 'Could not load accounts.', staleList: 'Could not reload the list. Showing the last snapshot.',
      requestError: 'Could not contact DSH.', invalidResponse: 'The server returned an unexpected response.', sessionError: 'Open or reload an authenticated DSH page.',
      unknown: 'Status unknown', new: 'Sign-in required', loginStatus: 'Waiting for sign-in', ready: 'Ready', error: 'Needs attention',
      login: 'Sign in', loginAgain: 'Sign in again', stop: 'Cancel sign-in', loginHelp: 'Complete sign-in in the system browser on the computer running DSH. The status will update here.', openSignIn: 'Open sign-in page', delegating: 'Agent is working on a delegated prompt…',
      test: 'Test', rename: 'Rename', remove: 'Remove', save: 'Save', close: 'Cancel',
      enabled: 'Delegation allowed', disabled: 'Delegation off', switchLabel: 'Allow delegation', gate: 'Before enabling delegation, select Test and wait for the account to pass.',
      confirmEnable: 'Allow delegation to this account?', enableHelp: 'The agent receives project access and may send the contents of files it reads to its provider. Launch currently requires a DSH session with Full access. In this mode, the CLI can run commands and modify files outside the project without further confirmation. Enable only for trusted projects.', enable: 'Allow',
      confirmRemove: 'Remove this account from the plugin?', removeHelp: 'The plugin will remove the account from the list and sign out its CLI session if it was connected.',
      footer: 'Agent limits', left: '{percent}% remaining', usageCaveat: 'Claude Code does not report limits on every check. The last available data is shown here.',
      usage: 'Subscription limits', usageUnknown: 'No usage data', usageStale: 'Usage data may be out of date', lastUpdated: 'Updated: {date}', lastChecked: 'Checked: {date}',
      period: 'Limit', fiveHour: 'Five-hour limit', weekly: 'Weekly limit', untilReset: 'Resets in: {duration}', resetPending: 'Waiting for updated limits', dayUnit: 'd', hourUnit: 'h', minuteUnit: 'min', underMinute: 'less than a minute', durationReset: 'Resets: {date}', resetUnknown: 'Reset time unknown',
      adding: 'Adding…', launching: 'Opening sign-in…', cancelling: 'Cancelling sign-in…', refreshing: 'Refreshing limits…', testing: 'Testing account…',
      saving: 'Saving…', removing: 'Removing…', working: 'Working…',
      added: 'Account added. You can now sign in.', launched: 'Sign-in requested. Check the system browser on the computer running DSH.',
      cancelled: 'Sign-in cancelled.', refreshed: 'Limit refresh requested.', tested: 'Test started. The result will appear on the account card.',
      taskAgents: 'Task agents', parentChat: 'Parent conversation', childChat: 'Child conversation', nativeChat: 'Open the agent conversation', runningChild: 'Running', idleChild: 'Inactive', completedChild: 'Completed', waitingChild: 'Waiting for input', childLoadError: 'Could not refresh the agent list.', refreshChildren: 'Refresh agent list',
      saved: 'Name saved.', switched: 'Delegation setting saved.', removed: 'Account removed.',
    };
    const styles = `
      .dsa-panel { container-type:inline-size; box-sizing:border-box; block-size:100%; min-block-size:0; overflow:auto; color:var(--dsw-alias-label-primary); font-size:14px; line-height:1.5; }
      .dsa-panel *, .dsa-panel *::before, .dsa-panel *::after { box-sizing:border-box; }
      .dsa-inner { max-inline-size:972px; margin-inline:auto; padding:clamp(16px,4cqi,46px); padding-block-end:48px; display:grid; gap:20px; min-inline-size:0; }
      .dsa-head, .dsa-list, .dsa-card, .dsa-form { display:grid; gap:12px; min-inline-size:0; }
      .dsa-panel h1, .dsa-panel h2, .dsa-panel h3, .dsa-panel p { margin:0; overflow-wrap:anywhere; }
      .dsa-panel h1 { font-size:26px; line-height:1.25; letter-spacing:-.025em; font-weight:600; }
      .dsa-panel h2 { font-size:13px; color:var(--dsw-alias-label-secondary); font-weight:600; }
      .dsa-panel h3 { font-size:16px; font-weight:560; letter-spacing:-.015em; }
      .dsa-heading,.dsa-tools { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:14px; }
      .dsa-heading p { margin-top:5px; font-size:13px; }
      .dsa-heading > div:first-child { flex:1 1 270px; }
      .dsa-tools { margin-top:5px; gap:10px; }
      .dsa-tabs { display:flex; gap:2px; padding:3px; border-radius:11px; background:var(--dsw-alias-bg-layer-1); max-width:100%; flex-wrap:wrap; }
      .dsa-tabs button[data-filter] { background:transparent; color:var(--dsw-alias-label-secondary); font-size:13px; padding:5px 11px; min-height:30px; border:0; border-radius:8px; }
      .dsa-tabs button[aria-pressed=true] { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); font-weight:550; }
      .dsa-tabs button span { font-size:11px; color:var(--dsw-alias-label-secondary); font-variant-numeric:tabular-nums; }
      .dsa-search { position:relative; display:flex; flex:1 1 165px; max-width:220px; align-items:center; color:var(--dsw-alias-label-secondary); }
      .dsa-search svg { position:absolute; left:11px; }
      .dsa-search input[type=search] { padding-left:34px; border-color:var(--dsw-alias-border-l1); background:transparent; }
      .dsa-search input::placeholder { color:var(--dsw-alias-label-secondary); }
      .dsa-subtle, .dsa-meta { color:var(--dsw-alias-label-secondary); }
      .dsa-meta { font-size:12px; }
      .dsa-toolbar, .dsa-row { display:flex; flex-wrap:wrap; align-items:center; gap:8px; min-inline-size:0; }
      .dsa-toolbar { gap:10px; }
      .dsa-spread { justify-content:space-between; }
      .dsa-card, .dsa-form, .dsa-message { padding:clamp(16px,2.4vw,24px); border:1px solid var(--dsw-alias-border-l1); border-radius:16px; background:var(--dsw-alias-bg-layer-1); }
      .dsa-card { gap:18px; padding:18px 22px 19px; }
      .dsa-card:focus { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
      .dsa-identity { display:grid; align-items:center; gap:12px; grid-template-columns:40px minmax(0,1fr) auto auto; }
      .dsa-logo { display:grid; place-items:center; width:40px; height:40px; border-radius:12px; color:color-mix(in srgb,var(--dsw-alias-brand-primary) 60%,var(--dsw-alias-label-primary)); background:color-mix(in srgb,var(--dsw-alias-brand-primary) 13%,transparent); }
      .dsa-logo[data-provider=claude] { color:#d5855c; background:#d5855c1c; }
      .dsa-name h3 { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .dsa-controls { display:flex; align-items:center; gap:12px; }
      .dsa-info,.dsa-details { color:var(--dsw-alias-label-secondary); font-size:13px; }
      .dsa-info summary { display:inline-flex; gap:7px; align-items:center; }
      .dsa-info p { margin-top:8px; max-width:78ch; }
      .dsa-panel summary { cursor:pointer; }
      .dsa-details { display:grid; gap:10px; border-top:1px solid var(--dsw-alias-border-l1); padding-top:14px; }
      .dsa-details ul { list-style:none; margin:4px 0; padding:0; }
      .dsa-details li { display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap; padding:5px 0; overflow-wrap:anywhere; color:var(--dsw-alias-label-primary); }
      .dsa-form { padding:clamp(14px,2.2cqi,20px); gap:10px; background:var(--dsw-alias-bg-layer-2); }
      .dsa-panel fieldset { margin:0; min-inline-size:0; }
      .dsa-form h3 { font-size:15px; font-weight:600; line-height:1.35; }
      .dsa-fields { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr)); gap:16px; }
      .dsa-form > .dsa-row { margin-top:5px; justify-content:flex-end; }
      .dsa-providers { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
      .dsa-providers label { display:flex; align-items:center; justify-content:center; gap:7px; cursor:pointer;
        background:var(--dsw-alias-bg-layer-1); border-radius:9px; padding:7px; font-size:13px;
        border:1px solid var(--dsw-alias-border-l2); position:relative; overflow-wrap:anywhere; }
      .dsa-providers label:has(:checked) { border-color:var(--dsw-alias-brand-primary);
        background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-layer-1)); }
      .dsa-providers label:has(:disabled) { opacity:.55; cursor:not-allowed; }
      .dsa-providers label:has(:focus-visible) { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
      .dsa-providers input[type=radio] { position:absolute; inset:0; margin:0; opacity:0; height:100%; cursor:inherit; }
      .dsa-providers svg { flex:none; }
      .dsa-provider-claude svg { color:#d5855c; }
      .dsa-provider-codex svg { color:color-mix(in srgb,var(--dsw-alias-brand-primary) 58%,var(--dsw-alias-label-primary)); }
      .dsa-field { display:grid; gap:6px; min-inline-size:0; }
      .dsa-panel button, .dsa-panel input, .dsa-panel select { font:inherit; font-size:13px; min-inline-size:0; max-inline-size:100%; border:1px solid var(--dsw-alias-border-l2); border-radius:9px; color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-1); min-block-size:34px; box-shadow:none; }
      .dsa-panel button { display:inline-flex; align-items:center; justify-content:center; gap:7px; padding:7px 12px; cursor:pointer; white-space:normal; overflow-wrap:anywhere; text-align:start; }
      .dsa-panel input, .dsa-panel select { inline-size:100%; padding:7px 10px; }
      .dsa-panel button.dsa-primary { border-color:transparent; background:var(--dsw-alias-brand-primary); color:#fff; font-weight:550; }
      .dsa-panel button.dsa-refresh { width:36px; padding:0; height:36px; border-color:var(--dsw-alias-border-l1); }
      .dsa-panel button.dsa-more { background:transparent; color:var(--dsw-alias-label-secondary); border:0; padding:0; width:30px; min-height:30px; }
      .dsa-panel button.dsa-danger { color:var(--dsw-alias-state-error-primary); }
      .dsa-panel button:disabled { opacity:.45; cursor:not-allowed; }
      .dsa-panel :is(button,input,select,a):focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:3px; }
      .dsa-panel button:not(:disabled):active { transform:scale(.98); }
      @media (hover:hover) and (pointer:fine) {
        .dsa-panel button:not(:disabled):hover { background:var(--dsw-alias-bg-layer-2); }
        .dsa-panel button.dsa-primary:not(:disabled):hover { background:color-mix(in srgb,var(--dsw-alias-brand-primary) 90%,black); }
      }
      @media (pointer:coarse) { .dsa-panel input, .dsa-panel select { font-size:16px; } .dsa-panel button { min-block-size:42px; } }
      .dsa-badge { display:inline-flex; align-items:center; gap:6px; font-size:12px; font-weight:500; color:var(--dsw-alias-label-secondary); margin-right:6px; }
      .dsa-badge::before { content:''; width:6px; height:6px; border-radius:50%; background:currentColor; flex:none; }
      .dsa-badge[data-status=ready]::before { background:var(--dsw-alias-state-success-primary); }
      .dsa-badge[data-status=busy] { color:color-mix(in srgb,var(--dsw-alias-brand-primary) 58%,var(--dsw-alias-label-primary)); }
      .dsa-badge:is([data-status=error],[data-status=noCli]),.dsa-panel .dsa-error { color:var(--dsw-alias-state-error-primary); }
      .dsa-badge:is([data-status=loginStatus],[data-status=paused],[data-status=new]),.dsa-panel .dsa-warn,.dsa-percent[data-low=true] { color:var(--dsw-alias-state-warn-primary); }
      .dsa-usage { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr)); gap:14px 36px; min-inline-size:0; }
      .dsa-usage > :not(.dsa-window) { grid-column:1/-1; }
      .dsa-window { display:grid; align-content:start; gap:8px; font-size:13px; }
      .dsa-window strong { font-weight:500; }
      .dsa-percent { font-weight:550; font-variant-numeric:tabular-nums; }
      .dsa-track { height:6px; border-radius:6px; overflow:hidden; background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent); }
      .dsa-track span { display:block; height:100%; border-radius:inherit; background:color-mix(in srgb,var(--dsw-alias-brand-primary) 76%,var(--dsw-alias-label-primary)); }
      .dsa-track[data-low=true] span { background:var(--dsw-alias-state-warn-primary); }
      .dsa-track[data-stale=true] span { background:var(--dsw-alias-label-secondary); }
      .dsa-panel a { color:var(--dsw-alias-brand-primary); text-decoration:underline; text-underline-offset:3px; }
      .dsa-note { white-space:pre-wrap; overflow-wrap:anywhere; }
      .dsa-actions { gap:4px; }
      .dsa-actions button { border-color:transparent; background:transparent; padding-inline:9px; color:var(--dsw-alias-label-secondary); font-size:12px; }
      .dsa-actions button.dsa-primary { color:var(--dsw-alias-label-primary); }
      .dsa-actions button.dsa-danger { margin-inline-start:auto; }
      .dsa-panel button.dsa-switch { display:inline-flex; gap:9px; align-items:center; padding:0; min-block-size:28px; background:transparent; border:0; color:var(--dsw-alias-label-secondary); font-size:12px; }
      .dsa-panel button.dsa-switch:hover { background:transparent; }
      .dsa-switch-mark { inline-size:34px; block-size:20px; padding:2px; border-radius:999px; display:inline-flex; flex:none; background:var(--dsw-alias-border-l2); }
      .dsa-switch-mark::before { content:''; inline-size:16px; block-size:16px; border-radius:50%; background:white; }
      .dsa-switch[aria-checked=true] .dsa-switch-mark { justify-content:flex-end; background:var(--dsw-alias-brand-primary); }
      @media (pointer:coarse) { .dsa-panel button.dsa-switch { min-block-size:42px; } }
      @container (max-width:760px) {
        .dsa-tools { flex-direction:column-reverse; align-items:stretch; }
        .dsa-tabs { align-self:start; }
        .dsa-search { flex:auto; max-width:none; }
      }
      @container (max-width:540px) {
        .dsa-panel h1 { font-size:22px; }
        .dsa-card { padding:15px; gap:14px; }
        .dsa-inner { gap:14px; }
        .dsa-toolbar { flex:1 0 100%; }
        .dsa-toolbar .dsa-primary { flex:1; }
        .dsa-identity { grid-template-columns:36px minmax(0,1fr) auto; gap:4px 9px; }
        .dsa-controls { grid-column:3; grid-row:1; gap:6px; }
        .dsa-logo { width:36px; height:36px; }
        .dsa-badge { grid-row:2; grid-column:2/-1; }
        .dsa-tabs { display:grid; grid-template-columns:1fr 1fr; width:100%; }
        .dsa-tabs button[data-filter] { padding:5px; }
        .dsa-usage { grid-template-columns:minmax(0,1fr); }
      }
    `;
    const footerStyles = `
      .dsa-footer { display:grid; gap:2px; min-inline-size:0; }
      .dsa-footer button { display:flex; align-items:center; gap:6px; inline-size:100%; min-inline-size:0; min-block-size:32px; border:0; border-radius:8px; background:transparent; color:var(--dsw-alias-label-primary); padding:4px 8px; font:inherit; text-align:start; cursor:pointer; }
      .dsa-footer button:focus-visible { outline:2px solid var(--dsw-alias-state-business-primary); outline-offset:-2px; }
      @media (hover:hover) { .dsa-footer button:hover { background:var(--dsw-alias-button-tool-bar-hover); } }
      .dsa-footer[data-rail] button { inline-size:36px; min-block-size:36px; justify-content:center; padding:0; margin-inline:auto; }
      .dsa-footer button { box-sizing:border-box; }
      .dsa-footer-rows svg { display:block; }
      .dsa-footer-rows .dsa-provider-claude { color:#d5855c; }
      .dsa-footer-rows .dsa-provider-codex { color:color-mix(in srgb,var(--dsw-alias-brand-primary) 60%,var(--dsw-alias-label-primary)); }
      .dsa-footer .dsa-dot { width:6px; height:6px; background:var(--dsw-alias-label-secondary); border-radius:50%; flex:none; }
      .dsa-footer .dsa-dot[data-state=ready] { background:var(--dsw-alias-state-success-primary); }
      .dsa-footer .dsa-dot[data-state=busy] { background:var(--dsw-alias-brand-primary); }
      .dsa-meter { width:38px; height:4px; background:var(--dsw-alias-border-l2); border-radius:4px; flex:none; }
      .dsa-meter i { display:block; height:100%; border-radius:4px; background:var(--dsw-alias-brand-primary); }
      .dsa-meter[data-low=true] i { background:var(--dsw-alias-state-warn-primary); }
      .dsa-footer h2 { margin:0; font-size:.88em; font-weight:600; }
      .dsa-footer svg { flex:none; }
      .dsa-footer-label { flex:1; min-inline-size:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .dsa-footer-value { min-width:32px; text-align:right; flex:none; color:var(--dsw-alias-label-secondary); font-size:.88em; font-variant-numeric:tabular-nums; }
      .dsa-footer-rows { max-block-size:min(106px,16vh); overflow:auto; padding-inline-start:8px; }
    `;
    const effortStyles = `
      .dsa-effort { color:var(--dsw-alias-label-primary,#e2eaf5); padding:8px 12px 10px;
        background:color-mix(in srgb,currentColor 3%,transparent); border-radius:17px;
        box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 8%,transparent); }
      .dsa-effort-head { text-align:center; }
      .dsa-effort-head strong,.dsa-effort-head small { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .dsa-effort-head strong { font-family:inherit; font-size:14.5px; font-weight:450; line-height:20px; }
      .dsa-effort-head small { font-size:12px; line-height:17px; opacity:.68; margin-top:1px; }
      .dsa-effort-track { position:relative; margin-top:10px; height:28px; direction:ltr; }
      .dsa-effort-track input { cursor:pointer; position:absolute; inset:0; width:100%; height:100%; margin:0;
        opacity:0; appearance:none; padding:0; border:0; touch-action:none; }
      .dsa-effort-track input::-webkit-slider-thumb { appearance:none; width:28px; height:28px; }
      .dsa-effort-track input:disabled { cursor:default; }
      .dsa-effort-track:has(input:focus-visible) { outline:2px solid #78baff; outline-offset:3px; border-radius:16px; }
      .dsa-rail { position:absolute; inset:2px 0; border-radius:20px; overflow:hidden;
        background:color-mix(in srgb,currentColor 10%,transparent); box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 6%,transparent); }
      .dsa-fill { position:absolute; inset:0; background:#73b6ff; clip-path:inset(0 calc(100% - var(--pos)) 0 0); transition:clip-path .16s ease; }
      .dsa-ticks { position:absolute; inset:0 12px; display:flex; justify-content:space-between; align-items:center; }
      .dsa-ticks i { width:4px; height:4px; background:currentColor; opacity:.27; border-radius:50%; }
      .dsa-ticks i[data-lit] { background:white; opacity:.38; }
      .dsa-thumb { position:absolute; height:28px; width:28px; border-radius:50%; background:#fff;
        left:var(--pos); transform:translateX(-50%); transition:left .16s ease; box-shadow:0 1px 5px #0002; }
      .dsa-effort[data-ultra] strong { color:color-mix(in srgb,#ac73ff 70%,var(--dsw-alias-label-primary,#eee)); }
      .dsa-effort[data-ultra] .dsa-fill {
        background:radial-gradient(ellipse at 42% 115%,#bbb6ff9e,transparent 58%),
          linear-gradient(110deg,#506db8,#8966c1 26%,#6b76c3 48%,#a165cc 73%,#5378cd);
        background-size:175% 150%,220% 100%;
        background-position:25% 80%,10% 50%;
      }
      .dsa-star { position:absolute; border-radius:50%; background:#fff; box-shadow:0 0 3px #fff8; }
      @keyframes dsa-ultra-aurora {
        from { background-position:0% 50%,0% 50%; }
        to { background-position:100% 100%,100% 50%; }
      }
      @keyframes dsa-ultra-drift {
        0%,100% { transform:translate(-5px,1px) scale(.8); opacity:.38; }
        32% { transform:translate(1px,-4px) scale(1.15); opacity:.95; }
        63% { transform:translate(6px,0) scale(.75); opacity:.3; }
        82% { transform:translate(0,4px) scale(1); opacity:.72; }
      }
      @media (prefers-reduced-motion:no-preference) {
        .dsa-effort[data-ultra] .dsa-fill { animation:dsa-ultra-aurora 4s ease-in-out infinite alternate; }
        .dsa-star { animation:dsa-ultra-drift var(--drift) ease-in-out var(--phase) infinite; }
        .dsa-star:nth-child(even) { animation-direction:reverse; }
      }
      @media (prefers-reduced-motion:reduce) { .dsa-thumb,.dsa-fill { transition:none; } }
    `;

    const stars = [[6,46,1],[9,39,2],[12,52,2],[18,66,1],[27,47,2],[41,34,2],[45,55,1],
      [49,43,2],[53,28,1],[58,26,2],[68,47,2],[75,52,3],[84,27,2],[91,35,1]];

    function EffortScale({ directory, ...props }) {
      const state = React.useSyncExternalStore(
        listener => directory.store.subscribe(listener),
        () => directory.store.getSnapshot(),
      );
      const current = state.current;
      if (!current || !/^dsh-subscription-(codex|claude)-[0-9]+$/.test(current.provider)) return null;
      const group = state.groups.find(row => row.id === current.provider);
      const model = group?.models.find(row => row.id === current.model);
      if (!model?.reasoning?.efforts?.length) return null;
      return h(EffortSlider, { ...props, key:current.provider + '/' + current.model, directory, state, model });
    }

    function EffortSlider({ directory, state, model, locked, reportFailure, t }) {
      const { efforts, defaultEffort } = model.reasoning;
      const levels = defaultEffort === undefined ? [{ id:undefined, name:t('effortAuto') }, ...efforts] : efforts;
      const selected = state.current.reasoningEffort ?? defaultEffort;
      const [preview, setPreview] = useState(null);
      const dragging = useRef(false);
      const saving = useRef(false);
      const index = Math.max(0, Math.min(preview ?? levels.findIndex(row => row.id === selected), levels.length - 1));
      const level = levels[index];
      const label = ['low','medium','high','xhigh'].includes(level.id) ? t('effort_' + level.id) : level.name;
      const ultra = level.id === 'ultra';
      const disabled = locked || state.status === 'selecting' || state.routable === false;
      const fraction = index / Math.max(1, levels.length - 1);
      const position = 'calc(' + fraction * 100 + '% + ' + (14 - fraction * 28) + 'px)';

      async function choose(id) {
        if (disabled || saving.current || id === selected) { setPreview(null); return; }
        saving.current = true;
        try {
          const { provider, model } = state.current;
          const result = await directory.select({ provider, model, ...(id === undefined ? {} : { reasoningEffort:id }) });
          if (!result?.ok) reportFailure(t('effortError'));
        } catch {
          reportFailure(t('effortError'));
        } finally {
          saving.current = false;
          setPreview(null);
        }
      }

      return h('div', { className:'dsa-effort', 'data-ultra':ultra || undefined },
        h('style', null, effortStyles),
        h('div', { className:'dsa-effort-head' },
          h('strong', null, label), h('small', { title:model.name }, model.name)),
        h('div', { className:'dsa-effort-track', style:{ '--pos':position } },
          h('div', { className:'dsa-rail', 'aria-hidden':true },
            h('div', { className:'dsa-fill' }, ultra && stars.map(([x,y,size], i) =>
              h('i', { key:i, className:'dsa-star', style:{ left:x+'%', top:y+'%', width:size, height:size,
                opacity:.48+i%3*.15, '--drift':size === 1 ? '4s' : '8s', '--phase':-(i * 1.73) + 's' } }))),
            !ultra && h('div', { className:'dsa-ticks' }, levels.map((row,i) =>
              h('i', { key:i, 'data-lit':i <= index || undefined })))),
          h('div', { className:'dsa-thumb', 'aria-hidden':true }),
          h('input', { type:'range', min:0, max:levels.length-1, step:1, value:index,
            disabled:disabled || levels.length === 1, 'aria-label':t('effortLabel'), 'aria-valuetext':label,
            onKeyDown:event => {
              if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(event.key)) event.stopPropagation();
            },
            onPointerDown:event => {
              if (event.button !== 0) return;
              dragging.current = true;
              event.currentTarget.setPointerCapture(event.pointerId);
            },
            onChange:event => {
              const next = event.currentTarget.valueAsNumber;
              setPreview(next);
              if (!dragging.current) choose(levels[next].id);
            },
            onPointerUp:event => {
              if (!dragging.current) return;
              dragging.current = false;
              choose(levels[event.currentTarget.valueAsNumber].id);
            },
            onPointerCancel:() => { dragging.current = false; setPreview(null); },
            onLostPointerCapture:() => {
              if (dragging.current) { dragging.current = false; setPreview(null); }
            },
          })));
    }

    const progress = { add: 'adding', login: 'launching', cancel: 'cancelling', refresh: 'refreshing', test: 'testing', rename: 'saving', toggle: 'saving', remove: 'removing', delegate: 'delegating' };
    const success = { add: 'added', login: 'launched', cancel: 'cancelled', refresh: 'refreshed', test: 'tested', rename: 'saved', toggle: 'switched', remove: 'removed' };

    async function call(action, payload, signal) {
      const base = document.querySelector('base[href]') ? document.baseURI : new URL('.', window.location.href);
      const url = new URL('api/subscription-agents', base);
      if (url.origin !== window.location.origin) return { ok: false, message: 'requestError' };
      try {
        const deadline = AbortSignal.timeout(action === 'remove' ? 90000 : 20000);
        const response = await fetch(url, {
          method: 'POST', credentials: 'same-origin', redirect: 'error', signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-DSH-Subscription-Agents': '1' },
          body: JSON.stringify({ ...payload, action }),
        });
        if ([401, 403].includes(response.status)) return { ok: false, message: 'sessionError' };
        const result = await response.json().catch(() => null);
        if (signal?.aborted) return null;
        if (response.ok && result?.ok === true) return result;
        return { ok: false, message: 'invalidResponse', error: typeof result?.error === 'string' ? result.error : undefined };
      } catch {
        return signal?.aborted ? null : { ok: false, message: 'requestError' };
      }
    }

    function safeLoginUrl(account) {
      if (typeof account.loginUrl !== 'string') return null;
      try {
        const url = new URL(account.loginUrl);
        return url.protocol === 'https:' && !url.username && !url.password && !url.port
          && /oauth|authorize/.test(url.pathname) && url.href.length < 8192
          && signInHosts[account.provider]?.has(url.hostname) ? url.href : null;
      } catch { return null; }
    }
    function stamp(value) {
      return Number.isFinite(value) && value > 0 && !Number.isNaN(new Date(value).getTime()) ? value : null;
    }
    function formatDate(value) {
      const date = new Date(value);
      try { return new Intl.DateTimeFormat(document.documentElement.lang || undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date); }
      catch { return date.toLocaleString(); }
    }
    function Button({ children, type = 'button', variant, ...props }) {
      return h('button', { type, ...props, className: [props.className, variant && `dsa-${variant}`].filter(Boolean).join(' ') }, children);
    }
    // Lobe Icons 1.107.0 / Lucide 1.94.0 — THIRD_PARTY_NOTICES.md
    const icons = {
      'bot': [
        ['path', {"d": "M12 8V4H8"}],
        ['rect', {"width": "16", "height": "12", "x": "4", "y": "8", "rx": "2"}],
        ['path', {"d": "M2 14h2"}],
        ['path', {"d": "M20 14h2"}],
        ['path', {"d": "M15 13v2"}],
        ['path', {"d": "M9 13v2"}],
      ],
      'plus': [
        ['path', {"d": "M5 12h14"}],
        ['path', {"d": "M12 5v14"}],
      ],
      'search': [
        ['path', {"d": "m21 21-4.34-4.34"}],
        ['circle', {"cx": "11", "cy": "11", "r": "8"}],
      ],
      'info': [
        ['circle', {"cx": "12", "cy": "12", "r": "10"}],
        ['path', {"d": "M12 16v-4"}],
        ['path', {"d": "M12 8h.01"}],
      ],
      'refresh-cw': [
        ['path', {"d": "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"}],
        ['path', {"d": "M21 3v5h-5"}],
        ['path', {"d": "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"}],
        ['path', {"d": "M8 16H3v5"}],
      ],
      'ellipsis': [
        ['circle', {"cx": "12", "cy": "12", "r": "1"}],
        ['circle', {"cx": "19", "cy": "12", "r": "1"}],
        ['circle', {"cx": "5", "cy": "12", "r": "1"}],
      ],
      'chevron-up': [
        ['path', {"d": "m18 15-6-6-6 6"}],
      ],
      'codex': [
        ['path', {"clipRule": "evenodd", "d": "M8.086.457a6.105 6.105 0 013.046-.415c1.333.153 2.521.72 3.564 1.7a.117.117 0 00.107.029c1.408-.346 2.762-.224 4.061.366l.063.03.154.076c1.357.703 2.33 1.77 2.918 3.198.278.679.418 1.388.421 2.126a5.655 5.655 0 01-.18 1.631.167.167 0 00.04.155 5.982 5.982 0 011.578 2.891c.385 1.901-.01 3.615-1.183 5.14l-.182.22a6.063 6.063 0 01-2.934 1.851.162.162 0 00-.108.102c-.255.736-.511 1.364-.987 1.992-1.199 1.582-2.962 2.462-4.948 2.451-1.583-.008-2.986-.587-4.21-1.736a.145.145 0 00-.14-.032c-.518.167-1.04.191-1.604.185a5.924 5.924 0 01-2.595-.622 6.058 6.058 0 01-2.146-1.781c-.203-.269-.404-.522-.551-.821a7.74 7.74 0 01-.495-1.283 6.11 6.11 0 01-.017-3.064.166.166 0 00.008-.074.115.115 0 00-.037-.064 5.958 5.958 0 01-1.38-2.202 5.196 5.196 0 01-.333-1.589 6.915 6.915 0 01.188-2.132c.45-1.484 1.309-2.648 2.577-3.493.282-.188.55-.334.802-.438.286-.12.573-.22.861-.304a.129.129 0 00.087-.087A6.016 6.016 0 015.635 2.31C6.315 1.464 7.132.846 8.086.457zm-.804 7.85a.848.848 0 00-1.473.842l1.694 2.965-1.688 2.848a.849.849 0 001.46.864l1.94-3.272a.849.849 0 00.007-.854l-1.94-3.393zm5.446 6.24a.849.849 0 000 1.695h4.848a.849.849 0 000-1.696h-4.848z"}],
      ],
      'claude': [
        ['path', {"d": "M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z"}],
      ],
    };
    function Icon({ name, size = 16 }) {
      const brand = name === 'claude' || name === 'codex';
      const paint = brand ? { fill:'currentColor', fillRule:'evenodd' } :
        { fill:'none', stroke:'currentColor', strokeWidth:2, strokeLinecap:'round', strokeLinejoin:'round' };
      return h('svg', { width:size, height:size, viewBox:'0 0 24 24', ...paint, 'aria-hidden':true },
        icons[name]?.map(([tag, attrs], key) => h(tag, { ...attrs, key })));
    }

    function PanelIcon() {
      return h(Icon, { name:'bot', size:18 });
    }

    function isStale(account, win, now) {
      const sample = stamp(win.sampledAt) ?? stamp(account.usage?.updatedAt);
      const reset = stamp(win.resetAt);
      return !sample || now - sample >= 6 * 60 * 1000 || account.status === 'error' || (reset !== null && reset <= now);
    }
    function fiveHourWindow(account) {
      const windows = account.usage?.windows;
      if (!Array.isArray(windows)) return;
      return windows.find(win => win && /^(5\s*h|5 часов)$/.test(typeof win.label === 'string' ? win.label.trim() : ''));
    }

    function SidebarUsage({ wide, t, openPanel }) {
      const [snapshot, setSnapshot] = useState(null);
      useEffect(() => {
        if (!wide) return undefined;
        const controller = new AbortController();
        let active = false;
        async function update() {
          if (active || document.visibilityState === 'hidden') return;
          active = true;
          const result = await call('list', {}, controller.signal);
          active = false;
          if (controller.signal.aborted) return;
          if (result?.ok && Array.isArray(result.accounts)) setSnapshot(result.accounts);
        }
        void update();
        const timer = window.setInterval(update, 3000);
        document.addEventListener('visibilitychange', update);
        return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', update); };
      }, [wide]);
      return h('section', { className: 'dsa-footer', 'data-rail': !wide || undefined, 'aria-label': t('footer') }, h('style', null, footerStyles),
        h('h2', null, h('button', { type: 'button', onClick: () => openPanel(), 'aria-label': t('footer'), title: t('footer') }, h(PanelIcon),
          wide && h('span', { className: 'dsa-footer-label' }, t('footer')))),
        wide && snapshot?.length > 0 && h('div', { className: 'dsa-footer-rows' }, snapshot.map(account => {
          const provider = providers[account.provider] || t('unknown');
          const name = account.name || provider;
          const win = fiveHourWindow(account);
          const value = Number.isFinite(win?.usedPercent) ? percentLeft(win.usedPercent) : null;
          const stale = value !== null && isStale(account, win, Date.now());
          const title = `${provider} #${account.number} · ${name} · ${t('fiveHour')}: ${value === null ? t('usageUnknown') : t('left', { percent: value })}${stale ? ' · ' + t('usageStale') : ''}`;
          return h('button', { key: account.id, type: 'button', title, 'aria-label': title, onClick: () => openPanel(account.id) },
            h('span', { className:'dsa-dot', 'data-state':account.busy === 'delegate' ? 'busy' : account.enabled ? account.status : 'off' }),
            h('span', { className:'dsa-provider-' + account.provider, 'aria-hidden':true }, h(Icon, { name:account.provider, size:16 })),
            h('span', { className: 'dsa-footer-label' }, name),
            value !== null && h('span', { className:'dsa-meter', 'aria-hidden':true, style:stale ? {opacity:0.45} : undefined, 'data-low':!stale && value <= 15 },
              h('i', { style:{ width:value + '%' } })),
            h('span', { className: 'dsa-footer-value', 'aria-hidden': true }, value === null ? '—' : `${stale ? '≈' : ''}${value}%`));
        })));
    }

    function TaskAgents({ wide, t, useSessions, useSessionStatus, openNativeSession, refreshChildren }) {
      const listing = useSessions(state => state);
      const statuses = useSessionStatus(state => state);
      const current = Object.values(listing.byId).find(row => (row.retainedBy?.mainView ?? 0) > 0);
      const parentId = current?.origin === 'subagent' ? current.parentId : current?.id;
      const summary = parentId ? listing.byId[parentId] : undefined;
      const catalog = parentId ? listing.projectionsBySession[parentId] : undefined;
      const children = (catalog?.values?.subagentCatalog ?? []).filter(entry => entry.mode === 'continuable');
      const [error, setError] = useState(false);
      const [refreshing, setRefreshing] = useState(false);
      useEffect(() => {
        let disposed = false;
        setError(false);
        if (!parentId) return undefined;
        setRefreshing(true);
        Promise.resolve(refreshChildren(parentId)).catch(() => { if (!disposed) setError(true); })
          .finally(() => { if (!disposed) setRefreshing(false); });
        return () => { disposed = true; };
      }, [parentId]);
      async function retry() {
        if (refreshing || !parentId) return;
        setRefreshing(true); setError(false);
        try { await refreshChildren(parentId); } catch { setError(true); }
        finally { setRefreshing(false); }
      }
      if (!parentId || (children.length === 0 && !error)) return null;
      const parentTitle = summary?.displayTitle || t('parentChat');
      return h('section', { className: 'dsa-footer dsa-task-tree', 'data-rail': !wide || undefined, 'aria-label': t('taskAgents') },
        h('style', null, footerStyles + `
          .dsa-task-tree { border-block-start:1px solid var(--dsw-alias-border-l1); padding-block-start:7px; margin-block-end:7px; }
          .dsa-task-tree .dsa-child-list { margin:0 0 0 14px; padding:0 0 0 5px; list-style:none; border-inline-start:1px solid var(--dsw-alias-border-l1); max-block-size:min(180px,24vh); overflow:auto; }
          .dsa-task-tree .dsa-child-label { display:grid; gap:1px; flex:1; min-inline-size:0; }
          .dsa-task-tree .dsa-child-status { font-size:10px; color:var(--dsw-alias-label-secondary); }
          .dsa-task-tree .dsa-child-dot { inline-size:5px; block-size:5px; border-radius:50%; background:var(--dsw-alias-label-secondary); flex:none; }
          .dsa-task-tree .dsa-child-dot[data-status=running] { background:var(--dsw-alias-brand-primary); }
          .dsa-task-tree .dsa-child-dot[data-status=waiting] { background:var(--dsw-alias-state-warn-primary); }
          .dsa-task-tree button[aria-current=page] { background:var(--dsw-alias-bg-layer-2); }
          .dsa-task-tree .dsa-tree-tools { display:flex; align-items:center; gap:3px; }
          .dsa-task-tree .dsa-tree-refresh { inline-size:28px; flex:none; justify-content:center; padding:3px; }
          .dsa-task-tree .dsa-tree-error { margin:4px 8px; color:var(--dsw-alias-state-error-primary); font-size:11px; }
        `),
        h('h2', { className: 'dsa-tree-tools' },
          h('button', { type: 'button', onClick: () => openNativeSession(parentId), title: t('taskAgents'), 'aria-label': t('taskAgents') },
            h(PanelIcon), wide && h('span', { className: 'dsa-footer-label' }, t('taskAgents'))),
          wide && h('button', { type: 'button', className: 'dsa-tree-refresh', disabled: refreshing, 'aria-label': t('refreshChildren'), title: t('refreshChildren'), onClick: retry }, '↻')),
        wide && h('button', { type: 'button', title: `${t('parentChat')}: ${parentTitle}`, 'aria-label': `${t('parentChat')}: ${parentTitle}`, 'aria-current': current?.id === parentId ? 'page' : undefined, onClick: () => openNativeSession(parentId) },
          h('span', { 'aria-hidden': true }, '↖'), h('span', { className: 'dsa-footer-label' }, parentTitle)),
        wide && children.length > 0 && h('ul', { className: 'dsa-child-list' }, children.map(entry => {
          const childSummary = listing.byId[entry.id];
          const status = statuses.get(entry.id);
          const activity = status?.pendingInteraction ? 'waiting' : (status?.running ?? childSummary?.running) ? 'running'
            : childSummary?.projectionValues?.subagentTiming?.lastTurnCompleted === true ? 'completed' : 'idle';
          const title = entry.label || entry.name || childSummary?.displayTitle || t('childChat');
          const statusText = t({ waiting:'waitingChild', running:'runningChild', completed:'completedChild', idle:'idleChild' }[activity]);
          return h('li', { key: entry.id }, h('button', {
            type: 'button', title: `${title} · ${statusText}`, 'aria-label': `${t('nativeChat')}: ${title} · ${statusText}`,
            'aria-current': current?.id === entry.id ? 'page' : undefined,
            onClick: () => openNativeSession({ parentSessionId: parentId, childSessionId: entry.id, mode: entry.mode }),
          }, h('span', { className: 'dsa-child-dot', 'data-status': activity, 'aria-hidden': true }),
          h('span', { className: 'dsa-child-label' }, h('span', { className: 'dsa-footer-label' }, title), h('span', { className: 'dsa-child-status' }, statusText))));
        })),
        wide && error && h('p', { role: 'status', className: 'dsa-tree-error' }, t('childLoadError')));
    }

    function percentLeft(used) {
      return Number.isFinite(used) ? Math.max(0, Math.min(100, Math.floor(100 - used))) : null;
    }
    function resetDuration(reset, now, t) {
      const minutes = Math.floor((reset - now) / 60000);
      if (reset <= now) return t('resetPending');
      if (minutes < 1) return t('untilReset', { duration: t('underMinute') });
      const days = Math.floor(minutes / 1440);
      const hours = Math.floor(minutes % 1440 / 60);
      const mins = minutes % 60;
      const duration = days ? `${days} ${t('dayUnit')}${hours ? ` ${hours} ${t('hourUnit')}` : ''}`
        : hours ? `${hours} ${t('hourUnit')}${mins ? ` ${mins} ${t('minuteUnit')}` : ''}` : `${mins} ${t('minuteUnit')}`;
      return t('untilReset', { duration });
    }
    function Usage({ account, t }) {
      const [now, setNow] = useState(Date.now);
      useEffect(() => {
        const update = () => setNow(Date.now());
        const timer = window.setInterval(update, 1000);
        document.addEventListener('visibilitychange', update);
        return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', update); };
      }, []);
      const windows = Array.isArray(account.usage?.windows) ? account.usage.windows.filter(win => win && typeof win === 'object') : [];
      const stale = windows.some(win => isStale(account, win, now));
      if (!windows.length && account.status !== 'ready') return null;
      return h('section', { className: 'dsa-usage', 'aria-label': t('usage') },
        stale && h('p', { className: 'dsa-meta dsa-warn' }, t('usageStale')),
        windows.length === 0 && h('p', { className: 'dsa-meta' }, t('usageUnknown')),
        windows.map((win, index) => {
          const pct = percentLeft(win.usedPercent);
          const rawLabel = typeof win.label === 'string' ? win.label.trim() : '';
          const label = /^(5\s*h|5 часов)$/.test(rawLabel) ? t('fiveHour') : /^(7\s*d|7 дней)$/.test(rawLabel) ? t('weekly') : rawLabel || t('period');
          const reset = stamp(win.resetAt);
          return h('div', { className:'dsa-window', key:index },
            h('div', { className:'dsa-row dsa-spread' },
              h('strong', null, label),
              h('span', { className:'dsa-percent', 'data-low':pct !== null && pct <= 15 && !isStale(account,win,now) },
                pct === null ? '—' : t('left', { percent:pct }))),
            pct !== null && h('div', { className:'dsa-track', 'aria-hidden':true, 'data-low':pct <= 15,
              'data-stale':isStale(account,win,now) }, h('span', { style:{ width:pct + '%' } })),
            h('span', { className:'dsa-meta', title:reset ? t('durationReset', { date:formatDate(reset) }) : undefined },
              reset ? resetDuration(reset, now, t) : t('resetUnknown')));
        }));
    }

    function Editor({ kind, account, available, onSubmit, onClose, pending, t }) {
      const add = kind === 'add';
      const rename = kind === 'rename';
      const remove = kind === 'remove';
      const enable = kind === 'enable';
      const choices = Object.keys(providers).filter(provider => available[provider] === true);
      const [provider, setProvider] = useState(choices[0] || '');
      const [name, setName] = useState(rename ? account.name || '' : '');
      const titleId = useId();
      const first = useRef(null);
      useEffect(() => { first.current?.focus(); }, []);
      const effectiveProvider = choices.includes(provider) ? provider : choices[0] || '';
      return h('form', {
        onSubmit(event) {
          event.preventDefault();
          if (pending || (add && !effectiveProvider) || (rename && !name.trim())) return;
          if (add) onSubmit('add', { provider: effectiveProvider, ...(name.trim() ? { name: name.trim() } : {}) });
          else if (rename) onSubmit('rename', { id: account.id, name: name.trim() });
          else if (remove) onSubmit('remove', { id: account.id });
          else onSubmit('toggle', { id: account.id, enabled: true });
        },
        onKeyDown(event) {
          if (event.key === 'Escape' && !pending) { event.stopPropagation(); onClose(); }
        },
      }, h('fieldset', { className: 'dsa-form', disabled: pending, 'aria-labelledby': titleId },
        h('h3', { id: titleId }, t(add ? 'addTitle' : rename ? 'rename' : remove ? 'confirmRemove' : 'confirmEnable')),
        (add || remove || enable) && h('p', { className: 'dsa-subtle' }, t(add ? 'addHelp' : remove ? 'removeHelp' : 'enableHelp')),
        (add || rename) && h('div', { className: 'dsa-fields' },
          add && h('div', { className:'dsa-field' }, t('provider'),
            h('div', { className:'dsa-providers', role:'radiogroup', 'aria-label':t('provider') },
              Object.entries(providers).map(([id,label]) => h('label', { key:id, className:'dsa-provider-' + id },
                h('input', { type:'radio', name:'provider', value:id, checked:effectiveProvider === id,
                  ref:effectiveProvider === id ? first : undefined, disabled:!available[id], onChange:() => setProvider(id) }),
                h(Icon, { name:id, size:17 }), available[id] ? label : label + ' — ' + t('noCli'))))),
          h('label', { className: 'dsa-field' }, t(add ? 'name' : 'editName'), h('input', {
            ref: rename ? first : undefined, value: name, onChange: event => setName(event.target.value), placeholder: t('nameHint'), maxLength: 70, required: rename,
          }))),
        h('div', { className: 'dsa-row' },
          h('button', { type: 'button', ref: remove || enable ? first : undefined, onClick: onClose }, t('close')),
          h(Button, { type: 'submit', variant: remove ? 'danger' : 'primary', disabled: (add && !effectiveProvider) || (rename && !name.trim()) },
            t(add ? 'add' : rename ? 'save' : remove ? 'remove' : 'enable')))));
    }

    const quietNotes = new Set(['Проверка пройдена: CLI ответил OK.', 'Последняя задача завершена.', 'Последняя задача агента завершена.']);

    function Account({ account, available, edit, pending, begin, close, run, notice, focusTarget, t }) {
      const heading = useId();
      const card = useRef(null);
      const [expanded, setExpanded] = useState(false);
      const detailsId = useId();
      const { id } = account;
      useEffect(() => {
        if (focusTarget?.id !== id) return;
        card.current?.focus({ preventScroll: true });
        card.current?.scrollIntoView({ block: 'nearest' });
      }, [focusTarget, id]);
      const loginActive = account.status === 'login' || account.busy === 'login';
      const loginUrl = account.status === 'login' ? safeLoginUrl(account) : null;
      const currentPending = pending?.id === id;
      const pendingAction = currentPending ? pending.action : account.busy;
      const running = Boolean(pendingAction || loginActive);
      const cli = available[account.provider] === true;
      const rowName = account.name || providers[account.provider] || t('unknown');
      const exhausted = Array.isArray(account.usage?.windows) && account.usage.windows.some(win => win && win.usedPercent >= 100 && !isStale(account, win, Date.now()));
      const stateKey = !cli ? 'noCli' : loginActive ? 'loginStatus' : account.status !== 'ready'
        ? (account.status === 'error' ? 'error' : 'new') : pendingAction === 'delegate' ? 'busy'
        : pendingAction ? 'checking' : !account.testPassed ? 'error' : !account.enabled ? 'switchedOff'
        : exhausted ? 'paused' : 'ready';
      const showLogin = !loginActive && account.status !== 'ready';
      const showTest = !loginActive && account.status === 'ready' && !account.testPassed;
      function act(action, extra) { run(action, { id, ...extra }); }
      return h('article', { className:'dsa-card', ref:card, tabIndex:-1, 'aria-labelledby':heading },
        h('header', { className:'dsa-identity' },
          h('span', { className:'dsa-logo', 'data-provider':account.provider }, h(Icon, { name:account.provider, size:24 })),
          h('div', { className:'dsa-name' },
            h('h3', { id:heading, title:rowName }, rowName),
            h('div', { className:'dsa-meta' }, [providers[account.provider], account.number == null ? null : '#' + account.number].filter(Boolean).join(' · '))),
          h('span', { className:'dsa-badge', 'data-status':stateKey }, t(stateKey)),
          h('div', { className:'dsa-controls' },
            h(Button, {
              role:'switch', 'aria-checked':Boolean(account.enabled), 'aria-label':t('switchLabel') + ': ' + rowName,
              title:t(account.enabled ? 'enabled' : 'disabled'), className:'dsa-switch',
              disabled:Boolean(pending) || (!account.enabled && (!cli || account.status !== 'ready' || !account.testPassed || running)),
              onClick:event => account.enabled ? act('toggle', { enabled:false }) : begin('enable', id, event.currentTarget),
            }, h('span', { className:'dsa-switch-mark', 'aria-hidden':true })),
            h(Button, { className:'dsa-more', disabled:Boolean(edit), title:t('more'), 'aria-label':t('more') + ': ' + rowName,
              'aria-expanded':expanded, 'aria-controls':detailsId, onClick:() => setExpanded(!expanded) },
              h(Icon, { name:expanded ? 'chevron-up' : 'ellipsis', size:18 })))),
        !account.enabled && cli && account.status === 'ready' && account.testPassed !== true && !running && h('p', { className: 'dsa-meta' }, t('gate')),
        pendingAction && pendingAction !== 'delegate' && h('p', { role: 'status', className: 'dsa-meta' }, t(progress[pendingAction] || 'working')),
        account.status === 'login' && h('p', { className: 'dsa-subtle' }, t('loginHelp')),
        loginUrl && h('p', null, h('a', { href: loginUrl, target: '_blank', rel: 'noopener noreferrer' }, t('openSignIn'))),
        account.note && (expanded || account.status !== 'ready' || !account.testPassed || !quietNotes.has(account.note)) &&
          h('p', { className:'dsa-meta dsa-note', 'aria-live':'polite' }, account.note),
        h(Usage, { account, t }),
        (loginActive || showLogin || showTest) && h('div', { className:'dsa-row' },
          loginActive ? h(Button, { disabled:Boolean(pending), onClick:() => act('cancel') }, t('stop')) :
            h(Button, { variant:'primary', disabled:Boolean(pending) || !cli || running,
              onClick:() => act(showTest ? 'test' : 'login') }, t(showTest ? 'test' : 'login'))),
        expanded && h('div', { className:'dsa-details', id:detailsId },
          account.models?.length > 0 && h('details', null,
            h('summary', null, t('models') + ' · ' + account.models.length),
            h('ul', null, account.models.map(model => h('li', { key:model.id },
              h('span', null, model.name || model.id),
              h('span', { className:'dsa-meta' }, model.reasoning?.efforts?.map(e=>e.name).join(' · ')))))),
          account.provider === 'claude' && h('p', { className:'dsa-meta' }, t('usageCaveat')),
          h('div', { className:'dsa-row dsa-spread dsa-meta' },
            stamp(account.usage?.updatedAt) && h('span', null, t('lastUpdated', { date:formatDate(account.usage.updatedAt) })),
            stamp(account.checkedAt) && h('span', null, t('lastChecked', { date:formatDate(account.checkedAt) }))),
          h('div', { className:'dsa-row dsa-actions' },
            !loginActive && !showLogin && h(Button, { disabled:Boolean(pending) || !cli || running, onClick:() => act('login') }, t('loginAgain')),
            h(Button, { disabled:Boolean(pending) || !cli || running || !['ready','error'].includes(account.status), onClick:() => act('refresh') }, t(account.provider === 'claude' ? 'verifySignIn' : 'refresh')),
            !showTest && h(Button, { disabled:Boolean(pending) || !cli || running || !['ready','error'].includes(account.status), onClick:() => act('test') }, t('test')),
            h(Button, { disabled:Boolean(pending) || running, onClick:event => begin('rename', id, event.currentTarget) }, t('rename')),
            h(Button, { variant:'danger', disabled:Boolean(pending) || running, onClick:event => begin('remove', id, event.currentTarget) }, t('remove')))),
        edit && h(Editor, { key: edit.kind, kind: edit.kind, account, available, pending: Boolean(pending), onSubmit: run, onClose: close, t }),
        notice && h('p', { className: `dsa-note${notice.error ? ' dsa-error' : ''}`, role: notice.error ? 'alert' : 'status' }, notice.text));
    }

    function Panel({ t, usePanelTarget }) {
      const requested = usePanelTarget();
      const [query, setQuery] = useState('');
      const [filter, setFilter] = useState('all');
      function resetFilters() {
        setQuery('');
        setFilter('all');
      }
      useEffect(() => { if (requested) resetFilters(); }, [requested]);
      const [added, setAdded] = useState(null);
      const [snapshot, setSnapshot] = useState(null);
      const [listError, setListError] = useState(null);
      const [pending, setPending] = useState(null);
      const [notice, setNotice] = useState(null);
      const [edit, setEdit] = useState(null);
      const [checkUntil, setCheckUntil] = useState(0);
      const lifecycle = useRef(null);
      const requestId = useRef(0);
      const listRequest = useRef(null);
      const actionLock = useRef(false);
      const trigger = useRef(null);
      const addButton = useRef(null);
      const heading = useId();
      const accounts = snapshot?.accounts || [];
      const available = snapshot?.available || {};
      const filters = {
        all:() => true, on:a => a.enabled, busy:a => a.busy === 'delegate', off:a => !a.enabled,
      };
      const search = query.trim().toLowerCase();
      const visible = accounts.filter(a => edit?.id === a.id || filters[filter](a) &&
        [a.name, '#' + a.number, providers[a.provider]].some(value => value?.toLowerCase().includes(search)));
      const rapid = checkUntil > Date.now() || accounts.some(account => account.busy || account.status === 'login');
      const hasProvider = Object.keys(providers).some(provider => available[provider] === true);

      async function load(force = false) {
        const signal = lifecycle.current?.signal;
        if (!signal || signal.aborted) return;
        if (listRequest.current?.signal === signal && !force) return;
        const id = ++requestId.current;
        const request = { id, signal };
        listRequest.current = request;
        const result = await call('list', {}, signal);
        if (listRequest.current === request) listRequest.current = null;
        if (!result || signal.aborted || id !== requestId.current) return;
        if (!result.ok || !Array.isArray(result.accounts)) {
          setListError(result.error ? { text: result.error } : { key: result.message || 'invalidResponse' });
          return;
        }
        setListError(null);
        setSnapshot({ accounts: result.accounts, available: result.available || {} });
        if (result.accounts.some(account => account.busy || account.status === 'login')) setCheckUntil(0);
      }
      useEffect(() => {
        const controller = new AbortController();
        lifecycle.current = controller;
        void load();
        return () => controller.abort();
      }, []);
      useEffect(() => {
        const timer = window.setInterval(() => {
          if (document.visibilityState !== 'hidden' && !actionLock.current) void load();
        }, rapid ? 1800 : 3000);
        return () => window.clearInterval(timer);
      }, [rapid]);

      function begin(kind, id, button) {
        if (actionLock.current) return;
        trigger.current = button;
        setNotice(null);
        setEdit({ kind, id });
      }
      function close(focusFallback = false) {
        setEdit(null);
        const button = focusFallback ? addButton.current : trigger.current;
        button?.focus();
        trigger.current = null;
      }
      async function run(action, payload = {}) {
        const signal = lifecycle.current?.signal;
        if (!signal || signal.aborted || actionLock.current) return;
        actionLock.current = true;
        setPending({ action, id: payload.id });
        setNotice(null);
        let focusTarget;
        try {
          const result = await call(action, payload, signal);
          if (!result || signal.aborted) return;
          if (result.ok) {
            setNotice({ id: action === 'remove' ? undefined : payload.id, key: success[action] });
            if (['login', 'refresh', 'test', 'cancel'].includes(action)) setCheckUntil(Date.now() + 16000);
            if ((edit?.kind === action || (edit?.kind === 'enable' && action === 'toggle')) && edit.id === payload.id) {
              if (action === 'add' && result.account?.id) {
                resetFilters();
                setAdded({ id:result.account.id, at:Date.now() });
              }
              else focusTarget = action === 'remove' ? addButton.current : trigger.current;
              setEdit(null);
              trigger.current = null;
            }
          } else {
            setNotice({ id: payload.id, error: true, text: result.error, key: result.message });
          }
          await load(true);
        } finally {
          actionLock.current = false;
          if (!signal.aborted) {
            setPending(null);
            if (focusTarget) window.requestAnimationFrame(() => { if (!signal.aborted) focusTarget.focus(); });
          }
        }
      }
      useEffect(() => {
        if (!notice || notice.error) return;
        const timer = window.setTimeout(() => setNotice(null), 4200);
        return () => window.clearTimeout(timer);
      }, [notice]);
      const feedback = notice && { error: notice.error, text: notice.text || t(notice.key) };
      return h('section', { className: 'dsa-panel', 'aria-labelledby': heading }, h('style', null, styles),
        h('div', { className: 'dsa-inner' },
          h('header', { className:'dsa-heading' },
            h('div', null, h('h1', { id:heading }, t('title')),
              snapshot && h('p', { className:'dsa-subtle' }, accounts.length
                ? t('summary', { count:accounts.filter(filters.on).length, total:accounts.length }) : t('intro'))),
            h('div', { className:'dsa-toolbar' },
              h(Button, { className:'dsa-refresh', title:t('refreshAll'), 'aria-label':t('refreshAll'),
                disabled:Boolean(pending) || !accounts.some(account => available[account.provider] && !account.busy && account.status === 'ready'),
                onClick:() => run('refresh') }, h(Icon, { name:'refresh-cw', size:17 })),
              h('button', { type:'button', ref:addButton, className:'dsa-primary', disabled:Boolean(pending) || !hasProvider,
                onClick:event => begin('add', undefined, event.currentTarget) }, h(Icon, { name:'plus', size:17 }), t('add')))),
          snapshot && !hasProvider && h('p', { className:'dsa-meta dsa-warn' }, t('noProviders')),
          edit?.kind === 'add' && h(Editor, { key: 'add', kind: 'add', available, pending: Boolean(pending), onSubmit: run, onClose: () => close(), t }),
          pending && pending.id === undefined && h('p', { role: 'status', className: 'dsa-subtle' }, t(progress[pending.action])),
          feedback && notice.id === undefined && h('p', { className: `dsa-note${feedback.error ? ' dsa-error' : ''}`, role: feedback.error ? 'alert' : 'status' }, feedback.text),
          listError && h('div', { className: 'dsa-message dsa-head' },
            h('p', { role: 'alert', className: 'dsa-error dsa-note' }, `${t(snapshot ? 'staleList' : 'listError')} ${listError.text || t(listError.key)}`),
            h('div', null, h(Button, { disabled: Boolean(pending), onClick: () => load(true) }, t('retry')))),
          accounts.length > 0 && h('div', { className:'dsa-tools' },
            h('div', { className:'dsa-tabs', role:'group', 'aria-label':t('accounts') },
              Object.keys(filters).map(key => h(Button, { key, 'data-filter':key, disabled:Boolean(edit),
                'aria-pressed':filter === key, onClick:() => setFilter(key) }, t(key),
                h('span', null, accounts.filter(filters[key]).length)))),
            h('label', { className:'dsa-search' }, h(Icon, { name:'search' }),
              h('input', { type:'search', value:query, disabled:Boolean(edit), placeholder:t('search'),
                'aria-label':t('search'), onChange:event => setQuery(event.target.value) }))),
          h('section', { className:'dsa-list', 'aria-label':t('accounts') },
            accounts.length > 0 && !visible.length && h('div', { className:'dsa-message dsa-row dsa-spread' },
              h('p', null, t('noMatches')), h(Button, { onClick:resetFilters }, t('clearFilters'))),
            !snapshot && !listError && h('p', { role: 'status', className: 'dsa-subtle' }, t('loading')),
            snapshot && accounts.length === 0 && h('div', { className: 'dsa-message dsa-head' }, h('strong', null, t('empty')), h('p', { className: 'dsa-subtle' }, t('emptyHelp'))),
            visible.map(account => h(Account, {
              account, available, key: account.id, t, pending, begin, close: () => close(), run, focusTarget: added && (!requested || added.at >= requested.at) ? added : requested,
              edit: edit?.id === account.id ? edit : null,
              notice: notice?.id === account.id ? feedback : null,
            }))),
          h('details', { className:'dsa-info' },
            h('summary', null, h(Icon, { name:'info' }), t('accessInfo')),
            h('p', null, t('privacy')))));
    }

    return {
      inject: ['slots', 'locale', 'layout', 'sessions', 'uiWorkspace'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { ru, en, zh: en }), 'subscription agents: locale');
        const t = ctx.locale.bind(NS);
        let panelTarget;
        const listeners = new Set();
        const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
        const getTarget = () => panelTarget;
        const usePanelTarget = () => React.useSyncExternalStore(subscribe, getTarget);
        const openPanel = id => {
          panelTarget = { id, at: Date.now() };
          for (const listener of listeners) listener();
          ctx.layout.selectPanel(PANEL);
        };
        ctx.inject(['slots', 'modelDirectories'], scope => {
          scope.slots.inject('conversation.input.model.options', () => scope.slots.register({
            name:'conversation.input.model.options', id:PANEL + '.effort', order:-20, locale:NS,
            inject:sessionId => ({ directory:scope.modelDirectories.directoryFor(sessionId) }),
          }, EffortScale));
        });
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: PANEL, locale: NS, inject: () => ({ usePanelTarget }),
        }, Panel));

        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action', id: `${PANEL}.usage`, locale: NS, inject: () => ({ openPanel }),
        }, SidebarUsage));
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL, order: 80, label: () => t('panel'), locale: NS,
        }, PanelIcon));
      },
    };
  },
});
