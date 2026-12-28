import EditorJS from '@editorjs/editorjs'
import { CALLOUT_BLOCK_TYPE, CalloutBlock } from '../callout-block.ts'

const messages = {
    en: {
        heading: 'Callout playground',
        hint: 'Edit a block or use the six-dot menu to change its variant.',
        language: 'Language', theme: 'Dark theme', editor: 'Editor', layout: 'Layout',
        read: 'Read only', save: 'Save JSON', load: 'Load JSON', copy: 'Copy JSON',
        ready: 'Initial document', saved: 'JSON saved', loaded: 'Document loaded from JSON',
        copied: 'JSON copied', error: 'Action failed. Please try again.',
        samples: [
            'Select text to try <b>bold</b>, <i>italic</i> or a <a href="https://editorjs.io/">link</a>.',
            'Type a title or leave it blank to keep the default label.',
            'Save JSON before loading to keep your latest changes.',
            'First line<br>Second line with <b>formatting</b>.',
            'Do not paste personal information into a demo.',
        ],
        i18n: {
            tools: { calloutBlock: {
                'Заметка': 'Note', 'Совет': 'Tip', 'Важно': 'Important', 'Пример': 'Example', 'Запрет': 'Prohibition',
            } },
        },
    },
    ru: {
        heading: 'Песочница Callout',
        hint: 'Измените текст или выберите вариант блока в меню с шестью точками.',
        language: 'Язык', theme: 'Тёмная тема', editor: 'Редактор', layout: 'Оформление',
        read: 'Чтение', save: 'Сохранить JSON', load: 'Загрузить JSON', copy: 'Копировать JSON',
        ready: 'Исходный документ', saved: 'JSON сохранён', loaded: 'Документ загружен из JSON',
        copied: 'JSON скопирован', error: 'Не удалось выполнить действие. Повторите попытку.',
        samples: [
            'Выделите текст, чтобы добавить <b>жирный шрифт</b>, <i>курсив</i> или <a href="https://editorjs.io/">ссылку</a>.',
            'Введите заголовок или оставьте стандартную подпись.',
            'Перед загрузкой сохраните изменения в JSON.',
            'Первая строка<br>Вторая строка с <b>форматированием</b>.',
            'Не вставляйте в демо личные данные.',
        ],
        i18n: {
            ui: {
                blockTunes: { toggler: { 'Click to tune': 'Настройки блока', 'or drag to move': 'или перетащите блок' } },
                inlineToolbar: { converter: { 'Convert to': 'Преобразовать в' } },
                toolbar: { toolbox: { Add: 'Добавить' } },
                popover: { Filter: 'Поиск', 'Nothing found': 'Ничего не найдено', 'Convert to': 'Преобразовать в' },
            },
            toolNames: { 'Callout Block': 'Выноска', Text: 'Текст', Bold: 'Жирный', Italic: 'Курсив', Link: 'Ссылка' },
            tools: {
                calloutBlock: { 'Callout title': 'Заголовок', 'Callout text': 'Текст блока' },
                link: { 'Add a link': 'Добавьте ссылку' },
            },
            blockTunes: {
                delete: { Delete: 'Удалить', 'Click to delete': 'Нажмите для удаления' },
                moveUp: { 'Move up': 'Вверх' }, moveDown: { 'Move down': 'Вниз' },
            },
        },
    },
}

const params = new URLSearchParams(location.search)
let lang = (params.get('lang') ?? navigator.language).startsWith('ru') ? 'ru' : 'en'
let appearance = 'minimal'
let readOnly = false
let editor
let snapshot
let draft = {
    blocks: ['note', 'tip', 'warning', 'example', 'prohibition'].map((code, index) => ({
        type: CALLOUT_BLOCK_TYPE,
        data: { code, text: messages[lang].samples[index] },
    })),
}

const json = document.querySelector('#json')
const status = document.querySelector('output')
const buttons = document.querySelectorAll('button')

function updateControls() {
    document.documentElement.lang = lang
    for (const element of document.querySelectorAll('[data-text]')) {
        element.textContent = messages[lang][element.dataset.text]
    }
    for (const element of document.querySelectorAll('[data-label]')) {
        const label = messages[lang][element.dataset.label]
        element.setAttribute('aria-label', label)
        element.title = label
    }
    for (const button of buttons) {
        if (button.dataset.lang) button.setAttribute('aria-pressed', button.dataset.lang === lang)
        if (button.dataset.layout) button.setAttribute('aria-pressed', button.dataset.layout === appearance)
        button.disabled = readOnly && button.id === 'save'
    }
    document.querySelector('#read').setAttribute('aria-pressed', readOnly)
    status.textContent = messages[lang][status.dataset.message]
}

function notify(key) {
    status.dataset.message = key
    status.toggleAttribute('data-error', key === 'error')
    status.textContent = messages[lang][key]
}

async function render() {
    editor?.destroy()
    editor = new EditorJS({
        holder: 'editor',
        minHeight: 0,
        tools: {
            [CALLOUT_BLOCK_TYPE]: {
                class: CalloutBlock,
                inlineToolbar: ['bold', 'italic', 'link'],
                config: { appearance },
            },
        },
        i18n: { messages: messages[lang].i18n },
        data: structuredClone(draft),
        readOnly,
    })
    await editor.isReady
}

// Keep the displayed JSON separate from unsaved edits and render all user text as text nodes.
function showSnapshot(data) {
    snapshot = JSON.stringify(data, null, 2)
    json.replaceChildren()
    const tokens = /"(?:[^"\\]|\\.)*"|\d+/g
    let offset = 0
    for (const match of snapshot.matchAll(tokens)) {
        json.append(snapshot.slice(offset, match.index))
        const token = document.createElement('span')
        token.textContent = match[0]
        offset = match.index + match[0].length
        token.className = snapshot[offset] === ':' ? 'key' : match[0][0] === '"' ? 'string' : 'number'
        json.append(token)
    }
    json.append(snapshot.slice(offset))
    json.scrollTop = 0
}

async function act(button) {
    if (!button) {
        await render()
        showSnapshot(await editor.save())
        return notify('ready')
    }
    if (button.id === 'theme') {
        button.setAttribute('aria-pressed', document.documentElement.classList.toggle('dark'))
        return
    }
    if (button.id === 'copy') {
        await navigator.clipboard.writeText(snapshot)
        return notify('copied')
    }
    if (button.id === 'save') {
        showSnapshot(await editor.save())
        return notify('saved')
    }
    if (button.id === 'load') {
        draft = JSON.parse(snapshot)
        await render()
        return notify('loaded')
    }
    if (button.getAttribute('aria-pressed') === 'true' && button.id !== 'read') return

    // Editor.js cannot save in read-only mode. Capture the working copy before entering it.
    if (!readOnly) draft = await editor.save()
    if (button.dataset.lang) lang = button.dataset.lang
    if (button.dataset.layout) appearance = button.dataset.layout
    if (button.id === 'read') readOnly = !readOnly
    await render()
}

async function run(button) {
    for (const control of buttons) control.disabled = true
    try {
        await act(button)
    } catch (error) {
        console.error(error)
        notify('error')
    } finally {
        updateControls()
    }
}

for (const button of buttons) button.addEventListener('click', () => run(button))
run()
