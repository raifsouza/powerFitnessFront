import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CartService } from '../../../core/services/cart.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, FormsModule],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.scss'
})
export class NavbarComponent {
  private readonly router = inject(Router);
  readonly cartService = inject(CartService);
  readonly authService = inject(AuthService);

  termoBusca = signal('');

  readonly isAdmin = computed<boolean>(() => {
    if (!this.authService.isAuthenticated()) {
      return false;
    }

    const authAny = this.authService as unknown as {
      tipoUsuario?: () => string | null;
      role?: () => string | null;
      currentUser?: () => { tipoUsuario?: string; role?: string } | null;
      getToken?: () => string | null;
      token?: () => string | null;
    };

    const direto =
      authAny.tipoUsuario?.() ??
      authAny.role?.() ??
      authAny.currentUser?.()?.tipoUsuario ??
      authAny.currentUser?.()?.role;

    if (direto) {
      return direto.toUpperCase() === 'ADMIN';
    }

    const token = authAny.token?.() ?? authAny.getToken?.() ?? localStorage.getItem('token');
    if (!token) return false;

    try {
      const payloadBase64 = token.split('.')[1];
      if (!payloadBase64) return false;
      const json = JSON.parse(atob(payloadBase64.replace(/-/g, '+').replace(/_/g, '/')));
      const roleClaim = String(
        json.tipoUsuario ?? json.role ?? json.perfil ?? json.authority ?? ''
      ).toUpperCase();
      return roleClaim.includes('ADMIN');
    } catch {
      return false;
    }
  });

  readonly nomeCurtoUsuario = computed(() => {
  const nome = (this.authService.userName() || '').trim();
  if (!nome) return '';

  const partes = nome.split(/\s+/).filter(Boolean);
  if (partes.length === 1) return partes[0];
  return `${partes[0]} ${partes[partes.length - 1]}`;
  });

  buscar(): void {
    const q = this.termoBusca().trim();
    this.router.navigate(['/catalogo'], { queryParams: q ? { q } : {} });
  }
}