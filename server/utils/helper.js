const os = require('os');
const { UAParser } = require('ua-parser-js');
function getDeviceInfo(req) {
    const parser = new UAParser(
        req.headers['user-agent']
    );


    const result = parser.getResult();
    //  console.log(result);
    return result;
}

module.exports = { getDeviceInfo };
