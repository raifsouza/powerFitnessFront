import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  templateUrl: './footer.component.html',
  styleUrl: './footer.component.scss'
})
export class FooterComponent {
  emailClube = signal('');
  inscrito = signal(false);
  mensagemErro = signal('');

  assinarClube(): void {
    const email = this.emailClube().trim();
    const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    if (!emailValido) {
      this.mensagemErro.set('Informe um e-mail válido.');
      this.inscrito.set(false);
      return;
    }

    this.mensagemErro.set('');
    this.inscrito.set(true);
    this.emailClube.set('');
  }
}