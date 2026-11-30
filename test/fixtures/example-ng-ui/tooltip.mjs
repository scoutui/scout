// Runtime stub, shaped like an Angular FESM build: a decorator input set in
// the constructor, and one behind a getter and setter, which stays unread.
class ExTooltip {
    constructor() {
        this.position = 'below';
    }
    _message = '';
    get message() { return this._message; }
    set message(value) { this._message = value; }
}

class ExForm {}
class ExTooltipModule {}
class ɵExTooltipPatch {}

export { ExTooltip, ExForm, ExTooltipModule, ɵExTooltipPatch };
