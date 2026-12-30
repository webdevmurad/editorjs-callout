import {
    availableSections, escapeText, hasText, singleLineTitle,
    type CalloutBlockConfig, type CalloutBlockData, type Section,
} from './shared.js'
import styles from './callout-block.module.css'

export type RenderCalloutOptions = Pick<CalloutBlockConfig, 'appearance' | 'customVariants' | 'icons'> & {
    /** The same label keys as i18n.messages.tools.calloutBlock. */
    translations?: Readonly<Record<string, string>>
}

export function safeLink(value: string): boolean {
    try {
        const { protocol } = new URL(value, 'https://example.org/')
        return ['http:', 'https:', 'mailto:', 'tel:', 'sms:'].includes(protocol)
    } catch {
        return false
    }
}

// Keep values inside the color fallback in the style attribute, even in server HTML.
function colorToken(value: unknown): value is string {
    return hasText(value) && /^[a-z0-9#.,% ()+_/\-]+$/i.test(value) &&
        !/url\s*\(|\/\*/i.test(value) &&
        (typeof CSS === 'undefined' || CSS.supports('color', value))
}

function customStyle(section: Section): string {
    if (section.class) {
        return ''
    }
    const declarations = (['accent', 'surface'] as const).map((key) => {
        const color = section[key]
        const fallback = colorToken(color) ? color : `var(--default-${key})`
        return `--${key}:var(--editorjs-callout-${section.code}-${key}, ${fallback})`
    })
    return ` style="${declarations.join(';')}"`
}

export function createRenderer(sanitize: (text: string) => string) {
    return function renderCallout(data?: CalloutBlockData | null, options?: RenderCalloutOptions): string {
        const sections = availableSections(options)
        const section = sections.find(({ code }) => code === data?.code) ?? sections[0]
        const title = hasText(data?.title) ? singleLineTitle(data.title).trim() : ''
        const label = options?.translations?.[section.headerText]
        const heading = title || (hasText(label) ? label : section.headerText)
        const body = typeof data?.text === 'string' ? sanitize(data.text) : ''
        const classes = [styles.ceColoredBlock, section.class, options?.appearance === 'card' && styles.card]
        return `<div class="${classes.filter(Boolean).join(' ')}" id-code="${section.code}"${customStyle(section)}>` +
            `<div class="${styles.ceColoredBlockHeader}">` +
            `<span class="${styles.ceColoredBlockIcon}">${section.icon}</span>` +
            `<h3 class="${styles.ceColoredBlockTitle}">${escapeText(heading)}</h3></div>` +
            `<div class="${styles.ceColoredBlockBody}"><div class="${styles.ceColoredBlockText}">${body}</div></div></div>`
    }
}
