'use strict';

module.exports = class PublicError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
};
