// The real compiler, except that it throws when asked to build a program.
module.exports = {
  ...require("typescript"),
  createProgram() {
    throw new Error("createProgram");
  },
};
