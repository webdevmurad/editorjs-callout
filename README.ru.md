# Блок Callout для Editor.js

[English](README.md) · **Русский**

Добавляйте в Editor.js заметки, советы, предупреждения, примеры и запреты. В каждом блоке можно выбрать оформление, отредактировать текстовый заголовок и добавить основной текст с базовым форматированием и ссылками.

> **История проекта**
>
> Плагин написали в 2022 году для [Kalimat](https://kalimat.io/). Позже его доработали с помощью OpenAI Codex.

![Демонстрация Callout с выбором оформления, редактированием заголовка, сохранением и загрузкой JSON и режимом чтения](assets/callout-block-demo.gif)

## Установка

Установите [v0.5.2](https://github.com/webdevmurad/editorjs-callout/releases/tag/v0.5.2) с GitHub в приложение со сборкой ES-модулей и CSS. Для работы плагина нужен Editor.js. DOMPurify устанавливается вместе с плагином.

```sh
npm install @editorjs/editorjs@2.31.7 git+https://github.com/webdevmurad/editorjs-callout.git#v0.5.2
```

При установке с GitHub пакет собирается из исходников. Используйте Node.js 20.19 или новее в ветке 20.x, 22.12 или новее в ветке 22.x либо Node.js 24 и выше. Пример ниже проверен с Editor.js 2.31.7.

### Установка из готового архива релиза

Скачайте npm-архив из раздела **Assets** релиза в каталог проекта и выполните в нём команду ниже. [editorjs-callout-0.5.2.tgz](https://github.com/webdevmurad/editorjs-callout/releases/download/v0.5.2/editorjs-callout-0.5.2.tgz)

```sh
npm install @editorjs/editorjs@2.31.7 ./editorjs-callout-0.5.2.tgz
```

В архив входят собранный JavaScript, декларации TypeScript и CSS. Подключите их, как показано в примере ниже.

## Использование с Editor.js

Добавьте на страницу контейнер редактора.

```html
<div id="editorjs"></div>
```

Зарегистрируйте блок и подключите его стили в точке входа приложения.

```js
import EditorJS from '@editorjs/editorjs'
import { CalloutBlock, CALLOUT_BLOCK_TYPE } from 'editorjs-callout'
import 'editorjs-callout/style.css'

const editor = new EditorJS({
    holder: 'editorjs',
    tools: {
        [CALLOUT_BLOCK_TYPE]: {
            class: CalloutBlock,
            inlineToolbar: ['bold', 'italic', 'link'],
            config: { placeholder: 'Write a callout…' },
        },
    },
    data: {
        blocks: [
            {
                type: CALLOUT_BLOCK_TYPE,
                data: {
                    code: 'tip',
                    title: 'Before you publish',
                    text: 'Save a <b>backup</b> of your draft.',
                },
            },
        ],
    },
})
```

Ключ инструмента — `calloutBlock`. Блок поддерживает режим Editor.js «Только чтение».

Нажмите `Enter` или `Shift+Enter` в тексте Callout, чтобы начать новую строку. Чтобы добавить отдельный блок, используйте меню Editor.js `+`.

В TypeScript также доступны типы `CalloutBlockConfig` и `CalloutBlockData` из пакета `editorjs-callout`.

### Сохранённый JSON

`await editor.save()` возвращает весь документ Editor.js. Ниже показан JSON, сохранённый для блока «Совет» из примера выше. Сохраните возвращённый объект и передайте его в опцию `data` при повторном создании редактора.

```json
{
  "time": 1798354202045,
  "blocks": [
    {
      "id": "toPjMS--jm",
      "type": "calloutBlock",
      "data": {
        "id": "toPjMS--jm",
        "code": "tip",
        "title": "Before you publish",
        "text": "Save a <b>backup</b> of your draft."
      }
    }
  ],
  "version": "2.31.7"
}
```

- Для работы с API Editor.js используйте `id` самого блока. Если передать те же `data` в `editor.blocks.insert()`, Editor.js присвоит копии новый идентификатор блока.
- Для совместимости со старыми документами Callout сохраняет значение `data.id`. Если поле отсутствует, пустое, содержит только пробелы, `null` или строку `"null"`, используется идентификатор блока Editor.js. У копий значение `data.id` может совпадать.
- Каждый экземпляр Callout получает уникальный HTML-атрибут `id` на внешнем элементе. Этот идентификатор может измениться при повторной загрузке и не записывается в JSON.
- `data.code` — стабильный код варианта, который не зависит от подписи в интерфейсе. Поле принимает `note`, `tip`, `warning`, `example` и `prohibition`. Для пустого или неизвестного кода используется `note`.
- `data.title` — необязательный заголовок в виде обычного текста. Если поле пропущено или очищено, используется заголовок по умолчанию для выбранного варианта.
- `data.text` — форматированный HTML текста блока. При загрузке и сохранении Callout очищает его и сохраняет поддерживаемое форматирование, например `<b>`.

### Светлая и тёмная темы

При сборке из текущих исходников Callout учитывает CSS-свойство `color-scheme` контейнера редактора. Задайте `color-scheme: dark` на контейнере или его предке для тёмной темы либо `color-scheme: light dark`, чтобы использовать системную настройку.

### Локализация подписей вариантов и имён полей

Передайте следующий объект как опцию `i18n` в настройках Editor.js. В `i18n.messages.tools.calloutBlock` оставьте русские ключи вариантов и укажите переводы в значениях. Для вариантов без перевода сохраняются исходные русские подписи.

```js
const i18n = {
    messages: {
        tools: {
            calloutBlock: {
                'Заметка': 'Note',
                'Совет': 'Tip',
                'Важно': 'Important',
                'Пример': 'Example',
                'Запрет': 'Prohibition',
            },
        },
    },
}
```

Чтобы увидеть переводы, наведите курсор на блок и откройте настройки кнопкой с шестью точками. Выберите вариант и очистите поле заголовка, чтобы увидеть перевод заголовка по умолчанию. Он также отображается в режиме «Только чтение». Пользовательские заголовки отображаются в том виде, в котором их ввели.

Ключи `Callout title` и `Callout text` в том же объекте задают имена полей заголовка и текста, которые озвучивает скринридер. Для русского интерфейса добавьте `'Callout title': 'Заголовок Callout'` и `'Callout text': 'Текст Callout'`. Если перевод пропущен, поле сохраняет английское имя по умолчанию.

## Локальная сборка и тестирование

Выполните `npm ci`, чтобы установить зависимости из lock-файла и собрать пакет. После изменения исходников запустите `npm run build`. JavaScript, декларации TypeScript и стили появятся в `dist/`. Команда `npm pack` создаёт архив для установки в другом проекте.

Команда `npm test` пересобирает пакет и запускает автоматические тесты блока.

GitHub Actions выполняет `npm ci` и `npm test` на Node.js 20.19.0, 22.12.0, 24.x и 26.x. Проверка содержимого пакета и отдельные задания для Chromium, Firefox и WebKit запускаются на Node.js 24.x.

Для локального запуска браузерных тестов установите браузеры Playwright.

```sh
npx playwright install --only-shell chromium firefox webkit
npm run test:browser
```

Для проверки одного браузера укажите имя проекта, например `npm run test:browser -- --project=firefox`.

## Как приложить npm-пакет к релизу

Для тегов, в которых есть workflow **Release package**, публикация релиза в GitHub запускает сборку из тега. Workflow сверяет версию пакета с тегом, устанавливает архив в чистый проект и прикладывает его к релизу. Проверьте, что workflow прошёл и `.tgz` появился в разделе **Assets**.

Если включены неизменяемые релизы, запушьте тег и сохраните релиз как черновик. Перед публикацией черновика запустите **Release package** в GitHub Actions с этим тегом.

## Синхронизация `dev` после релиза

После публикации релиза из `main` перенесите его коммиты в `dev` через pull request. Замените `vX.Y.Z` на тег релиза.

```sh
git fetch origin
git switch -c sync/release-vX.Y.Z origin/dev
git merge --no-ff origin/main
git push -u origin sync/release-vX.Y.Z
```

При разрешении конфликтов сохраните более свежие изменения из `dev`. Проверьте, что версии в `package.json` и `package-lock.json` совпадают с версией релиза, а команда установки в каждом README ссылается на его тег.

Откройте pull request в `dev` и дождитесь проверки содержимого пакета, тестов на всех четырёх версиях Node.js и браузерных тестов в Chromium, Firefox и WebKit. Выберите **Create a merge commit**, чтобы сохранить историю релиза из `main`. В GitHub Actions проверьте, что те же проверки прошли на итоговом коммите `dev`.
