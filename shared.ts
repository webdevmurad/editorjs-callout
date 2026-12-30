import { BLOCKS_SECTION } from './sections.js'

export type CalloutBlockData = {
    id?: string | null
    code?: string | null
    title?: string | null
    text?: string
}

type BuiltInCode = (typeof BLOCKS_SECTION)[number]['code']

export type CalloutVariant<Code extends string = string> = {
    code: Code
    title: string
    icon: string
    accent?: string
    surface?: string
}

type VariantChoices<Code extends string> = {
    defaultVariant?: BuiltInCode | Code
    variants?: readonly (BuiltInCode | Code)[]
}

export type CalloutBlockConfig<Code extends string = string> = {
    placeholder?: string
    collapsible?: boolean
    defaultCollapsed?: boolean
    appearance?: 'minimal' | 'card'
    icons?: Partial<Record<BuiltInCode, string>>
} & (
    | (VariantChoices<never> & { customVariants?: undefined })
    | (VariantChoices<Code> & { customVariants: readonly CalloutVariant<Code>[] })
)

export type Section = {
    code: string
    headerText: string
    icon: string
    class?: string
    accent?: string
    surface?: string
}

// Editor.js inserts both menu titles and icons as HTML. Only bundled icons contain markup.
export function escapeText(text: string): string {
    return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export function hasText(value: unknown): value is string {
    return typeof value === 'string' && value.trim() !== ''
}

export function availableSections(config?: Pick<CalloutBlockConfig, 'icons' | 'customVariants'>): readonly Section[] {
    if (!config?.icons && !config?.customVariants) {
        return BLOCKS_SECTION
    }

    const sections: Section[] = BLOCKS_SECTION.map((section) => {
        const icon = config.icons?.[section.code]
        return hasText(icon) ? { ...section, icon: escapeText(icon.trim()) } : section
    })
    if (Array.isArray(config.customVariants)) {
        for (const variant of config.customVariants) {
            if (!hasText(variant?.code) || !/^[a-z][a-z0-9_-]*$/.test(variant.code) ||
                !hasText(variant.title) || !hasText(variant.icon) ||
                sections.some((section) => section.code === variant.code)) {
                continue
            }
            sections.push({
                code: variant.code,
                headerText: variant.title.trim(),
                icon: escapeText(variant.icon.trim()),
                accent: variant.accent,
                surface: variant.surface,
            })
        }
    }
    return sections
}

export function singleLineTitle(title: string): string {
    return title.replace(/[\r\n]+/g, ' ')
}

export function textSanitizerRules(): Record<string, Record<string, true>> {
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
