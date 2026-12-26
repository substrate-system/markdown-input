/** The in-page oracles that `newContext` installs. */
interface Window {
    __chaos:{
        fired:string[];
        errors:{ kind:string, message:string }[];
        fire (id:unknown):void;
        rendered (el:Element):boolean;
    }
}
