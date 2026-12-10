import type { BlockToolConstructorOptions, MenuConfig } from '@editorjs/editorjs'
import DOMPurify from 'dompurify'

import { calloutBlockIcon } from './assets/blockIcon'
import { BLOCKS_SECTION } from './sections'
import styles from './callout-block.module.css'

export const CALLOUT_BLOCK_TYPE = 'calloutBlock'

type InfoBlockData = {
    id?: string | null
    code?: string | null
    text?: string
}

type InfoBlockConfig = {
    placeholder?: string
}

type Section = (typeof BLOCKS_SECTION)[number]

function textSanitizerRules(): Record<string, Record<string, true>> {
    return {
        a: { href: true },
        b: {},
        br: {},
        div: {},
        em: {},
        i: {},
        span: {},
        strong: {},
    }
}

function sanitizeText(text: string): string {
    const rules = textSanitizerRules()

    return DOMPurify.sanitize(text, {
        ALLOWED_TAGS: Object.keys(rules),
        ALLOWED_ATTR: [],
        ADD_ATTR: (name, tag) => rules[tag]?.[name] === true,
        ALLOW_ARIA_ATTR: false,
        ALLOW_DATA_ATTR: false,
    })
}

export class CalloutBlock {
    private readonly readOnly: boolean
    private readonly element: HTMLDivElement

    static get toolbox() {
        return {
            icon: calloutBlockIcon,
            title: 'Callout Block',
        }
    }

    static get isReadOnlySupported(): boolean {
        return true
    }

    static get sanitize() {
        return { text: textSanitizerRules() }
    }

    constructor({
        data,
        config,
        api,
        readOnly,
        block,
    }: BlockToolConstructorOptions<InfoBlockData, InfoBlockConfig>) {
        this.readOnly = readOnly

        const section = this.getSelectedData(data?.code) ?? BLOCKS_SECTION[0]
        const legacyId = typeof data?.id === 'string' ? data.id.trim() : ''
        const id = legacyId && legacyId !== 'null' ? legacyId : block.id
        const text = typeof data?.text === 'string' ? data.text : ''
        const placeholder = readOnly ? undefined : api.i18n.t(config?.placeholder ?? '')

        this.element = this.createBlock(section, id, text, placeholder)
    }

    render(): HTMLDivElement {
        return this.element
    }

    renderSettings(): MenuConfig {
        if (this.readOnly) {
            return []
        }

        return BLOCKS_SECTION.map((section) => ({
            name: `colored-info-${section.code}`,
            title: section.headerText,
            icon: section.icon,
            isActive: () => this.element.getAttribute('id-code') === section.code,
            closeOnActivate: true,
            onActivate: () => this.selectedBlock(section.code),
        }))
    }

    save(blockContent: HTMLDivElement) {
        if (blockContent === null) {
            return
        }

        const content = blockContent.querySelector(`.${styles.ceColoredBlockText}`)

        return {
            id: blockContent.getAttribute('id'),
            code: blockContent.getAttribute('id-code'),
            text: sanitizeText(content?.innerHTML ?? ''),
        }
    }

    selectedBlock(code: string) {
        const section = this.getSelectedData(code)
        if (
            this.readOnly ||
            section === undefined ||
            this.element.getAttribute('id-code') === section.code
        ) {
            return
        }

        const header = this.element.querySelector(`.${styles.ceColoredBlockHeader}`)
        if (!header) {
            return
        }

        const title = document.createElement('h3')
        title.innerHTML = section.headerText

        this.removeClasses()
        this.element.setAttribute('id-code', section.code)
        this.element.classList.add(section.class)
        header.replaceChildren(title)
        header.insertAdjacentHTML('afterbegin', section.icon)
    }

    getSelectedData(code?: string | null) {
        return BLOCKS_SECTION.find((section) => section.code === code)
    }

    removeClasses() {
        BLOCKS_SECTION.forEach((section) => {
            this.element.classList.remove(section.class)
        })
    }

    private createBlock(
        section: Section,
        id: string,
        text: string,
        placeholder?: string,
    ): HTMLDivElement {
        const wrapper = document.createElement('div')
        wrapper.classList.add(styles.ceColoredBlock, section.class)
        wrapper.setAttribute('id-code', section.code)
        wrapper.id = id

        const header = document.createElement('div')
        header.classList.add(styles.ceColoredBlockHeader)

        const title = document.createElement('h3')
        title.innerHTML = section.headerText
        header.appendChild(title)
        header.insertAdjacentHTML('afterbegin', section.icon)

        const content = document.createElement('div')
        content.classList.add(styles.ceColoredBlockText)
        content.contentEditable = this.readOnly ? 'false' : 'true'
        if (placeholder !== undefined) {
            content.dataset.placeholder = placeholder
        }

        content.innerHTML = sanitizeText(text)

        const body = document.createElement('div')
        body.classList.add(styles.ceColoredBlockBody)
        body.appendChild(content)

        wrapper.append(header, body)

        return wrapper
    }
}
