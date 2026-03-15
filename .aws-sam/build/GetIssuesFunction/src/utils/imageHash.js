const crypto = require('crypto');

exports.computeHash = (imageBytes) => {
    return crypto.createHash('sha256').update(imageBytes).digest('hex');
};
