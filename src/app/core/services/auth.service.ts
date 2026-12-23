import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, tap, throwError } from 'rxjs';
import { API_BASE_URL } from './api-config';

export interface LoginRequest {
  email: string;
  senha: string;
}

export interface RegisterRequest {
  nomeCompleto: string;
  cpf: string;
  email: string;
  telefone: string;
  dataNascimento?: string;
  senha: string;
  confirmacaoSenha?: string;
  consentimentoLgpd: boolean;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  expiresInMs: number;
  tipoUsuario: 'CLIENTE' | 'ADMIN' | string;
  nome?: string;
}

interface SessaoUsuario {
  accessToken: string;
  tokenType: string;
  expiresAtMs: number;
  tipoUsuario: string;
  email: string;
  nome: string;
  roles: string[];
}

const STORAGE_KEY = 'pf_auth_session';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  private readonly sessaoSignal = signal<SessaoUsuario | null>(this.lerSessaoValida());

  readonly isAuthenticated = computed(() => {
    const s = this.sessaoSignal();
    return !!s?.accessToken && Date.now() < s.expiresAtMs;
  });

  readonly tipoUsuario = computed(() => this.sessaoSignal()?.tipoUsuario ?? '');
  readonly userEmail = computed(() => this.sessaoSignal()?.email ?? '');
  readonly userName = computed(() => {
    const s = this.sessaoSignal();
    if (!s) return '';
    return s.nome || this.extrairNomeDoEmail(s.nome);
  });
  readonly roles = computed(() => this.sessaoSignal()?.roles ?? []);
  readonly displayName = computed(() => this.formatarPrimeiroUltimoNome(this.userName()));
  readonly isAdmin = computed(() => {
    const s = this.sessaoSignal();
    if (!s || !this.isAuthenticated()) return false;
    return (
      s.tipoUsuario?.toUpperCase() === 'ADMIN' ||
      s.roles.some((r) => r.toUpperCase().startsWith('ROLE_ADMIN'))
    );
  });

  getToken(): string | null {
    return this.isAuthenticated() ? this.sessaoSignal()!.accessToken : null;
  }

  login(payload: LoginRequest): Observable<AuthResponse> {
    const body: LoginRequest = {
      email: payload.email.trim(),
      senha: payload.senha
    };

    return this.http.post<AuthResponse>(`${this.baseUrl}/auth/login`, body).pipe(
      tap((res) => {
        const claims = this.decodificarJwt(res.accessToken);
        const rolesJwt = this.extrairRolesDoJwt(claims);
        const tipo = (res.tipoUsuario || String(claims?.['tipoUsuario'] ?? 'CLIENTE')).toUpperCase();

        const rolesFinais = Array.from(
          new Set([
            ...rolesJwt,
            ...(tipo === 'ADMIN' ? ['ROLE_ADMIN'] : ['ROLE_CLIENTE'])
          ])
        );

        const emailToken = typeof claims?.['sub'] === 'string' ? claims['sub'] : body.email;
        const nomeToken =
          res.nome ||
          (typeof claims?.['nome'] === 'string' ? claims['nome'] : '') ||
          this.extrairNomeDoEmail(emailToken);

        const expiresIn = Number(res.expiresInMs) > 0 ? Number(res.expiresInMs) : 3600000;

        const sessao: SessaoUsuario = {
          accessToken: res.accessToken,
          tokenType: res.tokenType || 'Bearer',
          expiresAtMs: Date.now() + expiresIn,
          tipoUsuario: tipo,
          email: emailToken,
          nome: nomeToken,
          roles: rolesFinais
        };

        this.salvarSessao(sessao);
      }),
      catchError((err: HttpErrorResponse) => {
        const msg = this.traduzirErroLogin(err);
        return throwError(() => new Error(msg));
      })
    );
  }

  cadastrar(payload: RegisterRequest): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/auth/register`, payload);
  }

  logout(): void {
    this.sessaoSignal.set(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignora erro de storage
    }
  }

  private traduzirErroLogin(err: HttpErrorResponse): string {
    if (typeof err.error === 'string' && err.error.trim()) {
      return err.error;
    }
    if (err.error?.message) {
      return String(err.error.message);
    }
    if (err.status === 401) {
      return 'Credenciais inválidas.';
    }
    if (err.status === 403) {
      return 'Usuário inativo, bloqueado ou sem permissão administrativa ativa.';
    }
    if (err.status === 0) {
      return 'Não foi possível conectar ao servidor da API.';
    }
    return 'Falha ao realizar login.';
  }

  private extrairRolesDoJwt(claims: Record<string, unknown> | null): string[] {
    if (!claims) return [];
    const candidatas: string[] = [];

    for (const chave of ['roles', 'authorities', 'role']) {
      const valor = claims[chave];
      if (Array.isArray(valor)) {
        for (const item of valor) {
          if (typeof item === 'string') candidatas.push(item);
          else if (item && typeof item === 'object' && 'authority' in item) {
            candidatas.push(String((item as { authority: unknown }).authority));
          }
        }
      } else if (typeof valor === 'string') {
        candidatas.push(...valor.split(/[,\s]+/).filter(Boolean));
      }
    }

    if (typeof claims['scope'] === 'string') {
      candidatas.push(...claims['scope'].split(/\s+/).filter(Boolean));
    }

    return candidatas.map((r) => (r.startsWith('ROLE_') ? r : `ROLE_${r}`));
  }

  private decodificarJwt(token: string): Record<string, unknown> | null {
    try {
      const partes = token.split('.');
      if (partes.length < 2) return null;
      const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
      const json = decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(json) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  private salvarSessao(sessao: SessaoUsuario): void {
    this.sessaoSignal.set(sessao);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessao));
    } catch {
      // Ignora erro de storage
    }
  }

  private lerSessaoValida(): SessaoUsuario | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SessaoUsuario;
      if (!parsed?.accessToken || Date.now() >= parsed.expiresAtMs) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  private formatarPrimeiroUltimoNome(nomeCompleto: string): string {
    const partes = nomeCompleto.trim().split(/\s+/).filter(Boolean);
    if (partes.length <= 1) return partes[0] ?? '';
    return `${partes[0]} ${partes[partes.length - 1]}`;
  }

  private extrairNomeDoEmail(email: string): string {
    const prefixo = email.split('@')[0] || 'Usuário';
    return prefixo
      .split(/[._-]/)
      .filter(Boolean)
      .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
      .join(' ');
  }
}