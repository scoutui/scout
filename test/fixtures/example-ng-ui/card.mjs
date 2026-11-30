// Runtime stub, shaped like an Angular FESM build. Scout never executes a
// library's code: it reads input defaults from the class (emit-angular-file.ts).
import * as i0 from '@angular/core';
import { input } from '@angular/core';

class ExCard {
    elevation = input(1);
    cardTitle = input.required();
    static ɵcmp = i0.ɵɵngDeclareComponent({ type: ExCard, selector: "ex-card" });
}

class ExCardModule {}

export { ExCard, ExCardModule };
