/**
 * An error that carries an HTTP status. Routes and services throw it for expected problems
 * (bad input, not found, not allowed). The error middleware turns it into a JSON response.
 */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

module.exports = { HttpError };
