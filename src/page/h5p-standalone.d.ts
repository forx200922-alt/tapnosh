declare module "h5p-standalone" {
  export type H5POptions = {
    h5pJsonPath: string;
    contentJsonPath: string;
    librariesPath: string;
    frameJs: string;
    frameCss: string;
    embedType?: "div" | "iframe";
    frame?: boolean;
    copyright?: boolean;
    export?: boolean;
    icon?: boolean;
    fullScreen?: boolean;
  };

  export const H5P: new (element: HTMLElement, options: H5POptions) => Promise<void>;
}
