// The real compiler, except that its checker throws when asked for an export named `Toggle`.
const ts = require("typescript");

module.exports = {
  ...ts,
  createProgram(...args) {
    const program = ts.createProgram(...args);
    const getTypeChecker = program.getTypeChecker.bind(program);
    program.getTypeChecker = () => {
      const checker = getTypeChecker();
      const lookUp = checker.tryGetMemberInModuleExports.bind(checker);
      checker.tryGetMemberInModuleExports = (name, moduleSymbol) => {
        if (name === "Toggle") throw new Error("Toggle");
        return lookUp(name, moduleSymbol);
      };
      return checker;
    };
    return program;
  },
};
