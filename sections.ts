import { sectionIcons } from './assets/blockIcon'
import styles from './callout-block.module.css'

export const BLOCKS_SECTION = [
    {
        code: 'note',
        headerText: 'Заметка',
        class: styles.note,
        icon: sectionIcons.note,
    },
    {
        code: 'tip',
        headerText: 'Совет',
        class: styles.tip,
        icon: sectionIcons.tip,
    },
    {
        code: 'warning',
        headerText: 'Важно',
        class: styles.warning,
        icon: sectionIcons.warning,
    },
    {
        code: 'example',
        headerText: 'Пример',
        class: styles.example,
        icon: sectionIcons.example,
    },
    {
        code: 'prohibition',
        headerText: 'Запрет',
        class: styles.prohibition,
        icon: sectionIcons.prohibition,
    },
] as const
