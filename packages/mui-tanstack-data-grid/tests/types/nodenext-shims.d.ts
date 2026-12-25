// MUI 7's own declarations import this untyped subpath under `nodenext`. It isn't ours to fix,
// and `skipLibCheck` stays off so that our declarations are checked.
declare module 'react-transition-group/Transition' {
    export type TransitionProps = any;
    export type TransitionActions = any;
    export type TransitionStatus = any;
    export const Transition: any;
    export default Transition;
}
