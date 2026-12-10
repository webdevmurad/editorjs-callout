function blockIcon(shape: string): string {
    return `<svg width="20" height="20" viewBox="0 0 20 20" fill="none"
        stroke="currentColor" stroke-width="1.5" stroke-linecap="round"
        stroke-linejoin="round" aria-hidden="true">${shape}</svg>`
}

export const coloredInfoBlockIcon = blockIcon('<circle cx="10" cy="10" r="7"/><path d="M10 9v4m0-6h.01"/>')

export const sectionIcons = {
    note: blockIcon(
        '<path d="M4 3h12a1 1 0 0 1 1 1v8l-5 5H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/>' +
        '<path d="M12 17v-4a1 1 0 0 1 1-1h4M6 7h8m-8 3h4"/>',
    ),
    tip: blockIcon(
        '<path d="M7 14v-.6c0-1.7-3-2.7-3-5.4a6 6 0 1 1 12 0c0 2.7-3 3.7-3 5.4v.6H7Zm1 2.5h4m-3 2h2"/>',
    ),
    warning: blockIcon('<path d="M10 3 18 17H2L10 3Zm0 5v4m0 2.5h.01"/>'),
    example: blockIcon('<rect x="4" y="3" width="12" height="14" rx="2"/><path d="M7 8h6m-6 4h6"/>'),
    prohibition: blockIcon('<circle cx="10" cy="10" r="7"/><path d="m5 5 10 10"/>'),
}
