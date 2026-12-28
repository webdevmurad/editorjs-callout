import EditorJS from '@editorjs/editorjs'
import { CalloutBlock } from 'editorjs-callout'
import 'editorjs-callout/style.css'

new EditorJS({ holder: 'editor', tools: { calloutBlock: CalloutBlock } })
