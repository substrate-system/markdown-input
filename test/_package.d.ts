/**
 * The package under its own name, as `test/hydrate.ts` and `example-ssr/`
 * import it. This stands in for the types of every build, so that both
 * type-check on a checkout with no `dist/`.
 */
declare module '@substrate-system/md-input' {
    export const MdInput:{
        new ():HTMLElementTagNameMap['md-input'];
        readonly TAG:string;
        /** Not in the hydrate build. */
        render (
            props:Record<string, string|boolean>,
            options?:{ children?:string }
        ):string;
    }
}
