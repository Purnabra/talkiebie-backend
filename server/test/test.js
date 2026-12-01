const ffmpeg = require('fluent-ffmpeg');
const fsPrm = require('fs').promises;
const path = require('path');
console.log(path.parse(__filename));

ffmpeg("../public/uploads/a23ead0f-56d7-4cbe-8de1-cd227efb1484.webm")
    .noVideo()
    .audioCodec("copy")
    .format("ogg")
    .save("../public/uploads/a23ead0f-56d7-4cbe-8de1-cd227efb1484.ogg")
    .on("end", () => {
        console.log("Done");
    })
    .on("error", (err) => {
        console.error("FFmpeg error:", err);
    });