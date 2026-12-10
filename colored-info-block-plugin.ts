import type { MenuConfig } from '@editorjs/editorjs'
import DOMPurify from 'dompurify'
import { coloredInfoBlockIcon } from './assets/blockIcon'
import { BLOCKS_SECTION } from './sections'
import styles from './сolored-info-block.module.scss'

const generateId = () => {
    let s4 = () => {
        return Math.floor((1 + Math.random()) * 0x10000)
            .toString(16)
            .substring(1)
    }

    //id возвращается в формате 'aaaaaaaa'-'aaaa'-'aaaa'-'aaaa'-'aaaaaaaaaaaa'
    return s4() + s4() + '-' + s4() + '-' + s4() + '-' + s4() + '-' + s4() + s4() + s4()
}

export class ColoredInfoBlock {
    private api: any
    private readOnly: any
    private _data: any
    private defaultBlock: any
    private _element: any
    private _settings: any

    constructor({ data, config, api, readOnly }: any) {
        this.api = api
        this.readOnly = readOnly

        this._settings = config

        this._data = this.normalizeData(data)

        this.defaultBlock = BLOCKS_SECTION[0]

        this._element = this.getTag()
    }

    normalizeData(data: any) {
        type NewData = {
            id: number | null
            text: string
            code: string | number
        }

        const newData = <NewData>{}

        if (typeof data !== 'object') {
            data = {}
        }

        newData.id = data.id || null
        newData.text = typeof data.text === 'string' ? data.text : ''
        newData.code = data.code || this.defaultInfoBlock.id

        return newData
    }

    getTag() {
        const WRAP = document.createElement('DIV')
        const TAG = document.createElement('DIV')
        const BLOCK_HEADER = document.createElement('DIV')
        const HEADER_TITLE = document.createElement('H3')
        const BLOCK_BODY = document.createElement('DIV')

        const selectBlock = this.getSelectedData(this._data.code)

        TAG.innerHTML = DOMPurify.sanitize(this._data.text, {
            ALLOWED_TAGS: ['a', 'b', 'br', 'div', 'em', 'i', 'span', 'strong'],
            ALLOWED_ATTR: [],
            ADD_ATTR: (name, tag) => tag === 'a' && name === 'href',
            ALLOW_ARIA_ATTR: false,
            ALLOW_DATA_ATTR: false,
        })

        if(this._data.code && selectBlock !== undefined) {
            WRAP.classList.add(selectBlock.class)
            WRAP.setAttribute('id-code', selectBlock.code)
            WRAP.setAttribute('id', this._data.id)
            HEADER_TITLE.innerHTML = selectBlock.headerText
            BLOCK_HEADER.insertAdjacentHTML('afterbegin', selectBlock.icon)
        } else {
            WRAP.classList.add(this.defaultBlock.class)
            WRAP.setAttribute('id-code', this.defaultBlock.code)
            WRAP.setAttribute('id', generateId())
            HEADER_TITLE.innerHTML = this.defaultBlock.headerText
            BLOCK_HEADER.insertAdjacentHTML('afterbegin', this.defaultBlock.icon)
        }

        TAG.classList.add(styles.ceColoredBlockText)

        BLOCK_HEADER.appendChild(HEADER_TITLE)
        BLOCK_HEADER.classList.add(styles.ceColoredBlockHeader)

        BLOCK_BODY.classList.add(styles.ceColoredBlockBody)
        BLOCK_BODY.appendChild(TAG)

        WRAP.appendChild(BLOCK_HEADER)
        WRAP.appendChild(BLOCK_BODY)

        WRAP.classList.add(styles.ceColoredBlock)

        TAG.contentEditable = this.readOnly ? 'false' : 'true'

        TAG.dataset.placeholder = this.api.i18n.t(this._settings.placeholder || '')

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
        if (section === undefined || this._element.getAttribute('id-code') === section.code) {
            return
        }

        const headerSection = this._element.querySelector(`.${styles.ceColoredBlockHeader}`)
        const title = document.createElement('H3')
        title.innerHTML = section.headerText

        this.removeClasses()
        this._element.setAttribute('id-code', section.code)
        this._element.classList.add(section.class)
        headerSection.replaceChildren(title)
        headerSection.insertAdjacentHTML('afterbegin', section.icon)
    }

    getSelectedData(code: string) {
        return BLOCKS_SECTION.find(section => section.code === code)
    }

    removeClasses() {
        BLOCKS_SECTION.forEach(section => {
            this._element.classList.remove(section.class)
        })
    }

    get defaultInfoBlock() {
        return BLOCKS_SECTION[0]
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
