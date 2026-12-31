// The parts of React this client uses, typed by hand: @types/react is not an approved dependency.
declare module 'react' {
  export type ReactNode = any;
  export function useState<T>(initial: T | (() => T)): [T, (next: T | ((previous: T) => T)) => void];
  export function useEffect(effect: () => void | (() => void), deps?: unknown[]): void;
  export function useRef<T>(initial: T): { current: T };
  export function useSyncExternalStore<T>(subscribe: (listener: () => void) => () => void, snapshot: () => T): T;
}
declare module 'react-dom' {
  export function createPortal(children: any, container: Element): any;
}
declare module 'react-dom/client' {
  export function createRoot(el: Element): { render(node: any): void };
}
declare module 'react/jsx-runtime' {
  type Handler = (event: any) => void;
  export namespace JSX {
    type Element = any;
    interface ElementChildrenAttribute { children: unknown }
    interface IntrinsicAttributes { key?: string | number }
    interface Props {
      onClick?: Handler; onChange?: Handler; ref?: { current: any };
      [attribute: string]: any;
    }
    interface IntrinsicElements { [tag: string]: Props }
  }
  export const Fragment: any;
  export function jsx(type: any, props: any, key?: any): any;
  export function jsxs(type: any, props: any, key?: any): any;
}
// three.js ships no types of its own, and @types/three is not an approved dependency.
declare module 'three';
declare module 'three/addons/controls/OrbitControls.js';
