import { Component } from '@angular/core';

@Component({
  selector: 'app-unauthorized',
  standalone: true,
  template: `<div>Unauthorized Component</div>`
})
export class UnauthorizedComponent {}

@Component({
  selector: 'app-not-found',
  standalone: true,
  template: `<div>Not Found Component</div>`
})
export class NotFoundComponent {}
