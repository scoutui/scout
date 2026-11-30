// Runtime stub, shaped like an Angular FESM build. Scout never executes a
// library's code: it reads input defaults from the class (emit-angular-file.ts).
// Like Angular Material's button, `disabled` sits behind a getter and setter,
// so its default stays unread.
class ExButtonBase {
    constructor() {
        this.color = 'primary';
    }
    _disabled = false;
    get disabled() { return this._disabled; }
    set disabled(value) { this._disabled = value; }
}

class ExButton extends ExButtonBase {}

export { ExButton };
