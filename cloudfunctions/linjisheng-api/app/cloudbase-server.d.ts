export declare function cloudbaseListenOptions(_env: NodeJS.ProcessEnv): {
    readonly host: "0.0.0.0";
    readonly port: 9000;
};
export declare function cloudbaseApiPrefix(): string;
export declare function startCloudbaseServer(env?: NodeJS.ProcessEnv): import("http").Server<typeof import("http").IncomingMessage, typeof import("http").ServerResponse>;
