import { startCloudbaseServer } from "./cloudbase-server.js";
startCloudbaseServer().on("listening", () => {
    console.log("林继生哦哦 CloudBase API 已在 0.0.0.0:9000 启动");
});
