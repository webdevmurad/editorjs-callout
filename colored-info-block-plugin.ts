import type { BlockToolConstructorOptions, MenuConfig } from '@editorjs/editorjs'
import DOMPurify from 'dompurify'
import { coloredInfoBlockIcon } from './assets/blockIcon'
import { BLOCKS_SECTION } from './sections'
import styles from './сolored-info-block.module.scss'

type InfoBlockData = {
    id?: string | null
    code?: string | null
    text?: string
}

type InfoBlockConfig = { placeholder?: string }
type Section = (typeof BLOCKS_SECTION)[number]

export class ColoredInfoBlock {
    static get isReadOnlySupported(): boolean {
        return true
    }

    private readonly readOnly: boolean
    private readonly _element: HTMLDivElement

    constructor({ data, config, api, readOnly, block }: BlockToolConstructorOptions<InfoBlockData, InfoBlockConfig>) {
        this.readOnly = readOnly

        const section = this.getSelectedData(data?.code) ?? BLOCKS_SECTION[0]
        const legacyId = typeof data?.id === 'string' ? data.id.trim() : ''
        const id = legacyId && legacyId !== 'null' ? legacyId : block.id
        const text = typeof data?.text === 'string' ? data.text : ''
        const placeholder = readOnly ? undefined : api.i18n.t(config?.placeholder ?? '')
        this._element = this.getTag(section, id, text, placeholder)
    }

    private getTag(section: Section, id: string, text: string, placeholder?: string): HTMLDivElement {
        const WRAP = document.createElement('div')
        const TAG = document.createElement('div')
        const BLOCK_HEADER = document.createElement('div')
        const HEADER_TITLE = document.createElement('h3')
        const BLOCK_BODY = document.createElement('div')

        TAG.innerHTML = DOMPurify.sanitize(text, {
            ALLOWED_TAGS: ['a', 'b', 'br', 'div', 'em', 'i', 'span', 'strong'],
            ALLOWED_ATTR: [],
            ADD_ATTR: (name, tag) => tag === 'a' && name === 'href',
            ALLOW_ARIA_ATTR: false,
            ALLOW_DATA_ATTR: false,
        })

        WRAP.classList.add(styles.ceColoredBlock, section.class)
        WRAP.setAttribute('id-code', section.code)
        WRAP.id = id
        HEADER_TITLE.innerHTML = section.headerText
        BLOCK_HEADER.insertAdjacentHTML('afterbegin', section.icon)

        TAG.classList.add(styles.ceColoredBlockText)

        BLOCK_HEADER.appendChild(HEADER_TITLE)
        BLOCK_HEADER.classList.add(styles.ceColoredBlockHeader)
        BLOCK_BODY.classList.add(styles.ceColoredBlockBody)
        BLOCK_BODY.appendChild(TAG)

        WRAP.appendChild(BLOCK_HEADER)
        WRAP.appendChild(BLOCK_BODY)

        TAG.contentEditable = this.readOnly ? 'false' : 'true'
        if (placeholder !== undefined) {
            TAG.dataset.placeholder = placeholder
        }

        return WRAP
    }

    render() {
        return this._element
    }

    static get sanitize() {
        return {
            br: true,
            b: true,
            a: true,
            span: true,
            i: true,
        }
    }

    renderSettings(): MenuConfig {
        if (this.readOnly) {
            return []
        }

        return BLOCKS_SECTION.map(section => ({
            name: `colored-info-${section.code}`,
            title: section.headerText,
            icon: section.icon,
            isActive: () => this._element.getAttribute('id-code') === section.code,
            closeOnActivate: true,
            onActivate: () => this.selectedBlock(section.code),
        }))
    }

    selectedBlock(code: string) {
        const section = this.getSelectedData(code)
        if (this.readOnly || section === undefined || this._element.getAttribute('id-code') === section.code) {
            return
        }

        const headerSection = this._element.querySelector(`.${styles.ceColoredBlockHeader}`)
        if (!headerSection) {
            return
        }

        const title = document.createElement('H3')
        title.innerHTML = section.headerText

        this.removeClasses()
        this._element.setAttribute('id-code', section.code)
        this._element.classList.add(section.class)
        headerSection.replaceChildren(title)
        headerSection.insertAdjacentHTML('afterbegin', section.icon)
    }

    getSelectedData(code?: string | null) {
        return BLOCKS_SECTION.find(section => section.code === code)
    }

    removeClasses() {
        BLOCKS_SECTION.forEach(section => {
            this._element.classList.remove(section.class)
        })
    }

    save(toolsContent: HTMLDivElement) {
        if (toolsContent !== null) {
            return {
                id: toolsContent.getAttribute('id'),
                code: toolsContent.getAttribute('id-code'),
                text: toolsContent.querySelector(`.${styles.ceColoredBlockText}`)?.innerHTML ?? '',
            }
        }
    }

    static get toolbox() {
        return {
            icon: coloredInfoBlockIcon,
            title: 'Colored Info Block',
        }
    }
}
