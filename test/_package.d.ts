/**
 * The package under its own name, as `test/hydrate.ts` and `example-ssr/`
 * import it. This stands in for the types of every build, so that both
 * type-check on a checkout with no `dist/`.
 */
declare module '@substrate-system/md-input' {
    import type {
        FormatCommand
    } from '@substrate-system/markdown-area/generic'

    export const MdInput:{
        new ():HTMLElementTagNameMap['md-input'];
        readonly TAG:string;
        /** Not in the hydrate build. */
        render (
            props:Record<string, string|boolean>,
            options?:{ children?:string }
        ):string;
    }

    export const MdToolbar:{
        new ():HTMLElementTagNameMap['md-toolbar'];
        readonly TAG:string;
        /** Not in the hydrate build. */
        render (
            props:{ for?:string|null; disabled?:boolean },
            options?:{
                attrs?:Record<string, string>;
                children?:string;
            }
        ):string;
    }

    /** The built-in buttons, in order. Not in the hydrate build. */
    export const COMMANDS:readonly {
        readonly command:FormatCommand;
        readonly label:string;
        readonly icon:string;
    }[]

    /**
     * The markup of one built-in button. Not in the hydrate build.
     */
    export function buttonHtml (command:FormatCommand):string
}
