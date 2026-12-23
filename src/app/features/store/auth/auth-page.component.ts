import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators
} from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';


function senhaConfirmacaoValidator(): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const senha = group.get('senha')?.value ?? '';
    const confirmacao = group.get('confirmacaoSenha')?.value ?? '';
    if (!confirmacao) return null;
    return senha === confirmacao ? null : { senhaDivergente: true };
  };
}

function cpfValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const digits = String(control.value ?? '').replace(/\D+/g, '');
    if (!digits) return null;
    if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) {
      return { cpfInvalido: true };
    }
    return null;
  };
}

function telefoneValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const digits = String(control.value ?? '').replace(/\D+/g, '');
    if (!digits) return null;
    return digits.length === 10 || digits.length === 11 ? null : { telefoneInvalido: true };
  };
}

@Component({
  selector: 'app-auth-page',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <section class="pf-auth-wrap fade-in">
      <div class="pf-auth-card">
        <div class="pf-auth-logo font-editorial">PF</div>

        <h1>{{ modo() === 'login' ? 'Bem-vinda de volta' : 'Crie sua conta PowerFitness' }}</h1>
        <p class="pf-auth-sub">
          {{ modo() === 'login'
            ? 'Acesse sua conta para acompanhar pedidos e agilizar suas compras.'
            : 'Cadastre-se para gerenciar endereços, favoritos e pedidos em tempo real.' }}
        </p>

        <div class="pf-auth-switch">
          <button
            type="button"
            [class.active]="modo() === 'login'"
            [disabled]="enviando()"
            (click)="alternarModo('login')">
            Entrar
          </button>
          <button
            type="button"
            [class.active]="modo() === 'register'"
            [disabled]="enviando()"
            (click)="alternarModo('register')">
            Criar Conta
          </button>
        </div>

        @if (erroMsg()) {
          <div class="pf-error-banner">{{ erroMsg() }}</div>
        }

        @if (modo() === 'login') {
          <form [formGroup]="loginForm" (ngSubmit)="submitLogin()">
            <div class="pf-field">
              <label>E-mail</label>
              <input
                type="email"
                formControlName="email"
                placeholder="camila.vasconcelos@email.com.br"
                [class.is-invalid]="campoInvalido(loginForm, 'email')"
              />
              @if (campoInvalido(loginForm, 'email')) {
                <small class="pf-field-error">
                  @if (loginForm.controls.email.hasError('required')) {
                    Informe o seu e-mail.
                  } @else {
                    Digite um endereço de e-mail válido.
                  }
                </small>
              }
            </div>

            <div class="pf-field">
              <div class="pf-field__top">
                <label>Senha</label>
                <button type="button" class="pf-link-inline" (click)="esqueciSenha()">Esqueci minha senha</button>
              </div>
              <input
                type="password"
                formControlName="senha"
                placeholder="••••••••••••"
                [class.is-invalid]="campoInvalido(loginForm, 'senha')"
              />
              @if (campoInvalido(loginForm, 'senha')) {
                <small class="pf-field-error">Informe a sua senha.</small>
              }
            </div>

            <button type="submit" class="pf-submit-btn" [disabled]="enviando()">
              {{ enviando() ? 'ENTRANDO...' : 'ENTRAR NA CONTA' }}
            </button>
          </form>
        } @else {
          <form [formGroup]="registerForm" (ngSubmit)="submitRegister()">
            <div class="pf-grid-2">
              <div class="pf-field">
                <label>Nome Completo *</label>
                <input
                  type="text"
                  formControlName="nomeCompleto"
                  placeholder="Ex.: Camila Vasconcelos"
                  [class.is-invalid]="campoInvalido(registerForm, 'nomeCompleto')"
                />
                @if (campoInvalido(registerForm, 'nomeCompleto')) {
                  <small class="pf-field-error">Informe seu nome completo (mínimo 3 caracteres).</small>
                }
              </div>

              <div class="pf-field">
                <label>CPF *</label>
                <input
                  type="text"
                  inputmode="numeric"
                  maxlength="14"
                  formControlName="cpf"
                  placeholder="000.000.000-00"
                  (input)="onCpfInput($event)"
                  [class.is-invalid]="campoInvalido(registerForm, 'cpf')"
                />
                @if (campoInvalido(registerForm, 'cpf')) {
                  <small class="pf-field-error">
                    @if (registerForm.controls.cpf.hasError('required')) {
                      O CPF é obrigatório.
                    } @else {
                      Informe um CPF válido com 11 dígitos.
                    }
                  </small>
                }
              </div>
            </div>

            <div class="pf-grid-2">
              <div class="pf-field">
                <label>E-mail *</label>
                <input
                  type="email"
                  formControlName="email"
                  placeholder="camila@exemplo.com"
                  [class.is-invalid]="campoInvalido(registerForm, 'email')"
                />
                @if (campoInvalido(registerForm, 'email')) {
                  <small class="pf-field-error">
                    @if (registerForm.controls.email.hasError('required')) {
                      O e-mail é obrigatório.
                    } @else {
                      Digite um e-mail válido.
                    }
                  </small>
                }
              </div>

              <div class="pf-field">
                <label>Telefone / WhatsApp *</label>
                <input
                  type="text"
                  inputmode="numeric"
                  maxlength="15"
                  formControlName="telefone"
                  placeholder="(11) 99999-9999"
                  (input)="onTelefoneInput($event)"
                  [class.is-invalid]="campoInvalido(registerForm, 'telefone')"
                />
                @if (campoInvalido(registerForm, 'telefone')) {
                  <small class="pf-field-error">
                    @if (registerForm.controls.telefone.hasError('required')) {
                      O telefone/WhatsApp é obrigatório.
                    } @else {
                      Informe DDD + número (10 ou 11 dígitos).
                    }
                  </small>
                }
              </div>
            </div>

            <div class="pf-grid-2">
              <div class="pf-field">
                <label>Data de Nascimento (Opcional)</label>
                <input type="date" formControlName="dataNascimento" />
              </div>
              <div></div>
            </div>

            <div class="pf-grid-2">
              <div class="pf-field">
                <label>Senha *</label>
                <input
                  type="password"
                  formControlName="senha"
                  placeholder="Mínimo 8 caracteres"
                  [class.is-invalid]="campoInvalido(registerForm, 'senha')"
                />
                @if (campoInvalido(registerForm, 'senha')) {
                  <small class="pf-field-error">
                    @if (registerForm.controls.senha.hasError('required')) {
                      A senha é obrigatória.
                    } @else {
                      A senha deve ter no mínimo 8 caracteres.
                    }
                  </small>
                }
              </div>

              <div class="pf-field">
                <label>Confirmação de Senha *</label>
                <input
                  type="password"
                  formControlName="confirmacaoSenha"
                  placeholder="Repita sua senha"
                  [class.is-invalid]="campoInvalido(registerForm, 'confirmacaoSenha') || senhaDivergente()"
                />
                @if (campoInvalido(registerForm, 'confirmacaoSenha')) {
                  <small class="pf-field-error">Confirme a sua senha.</small>
                } @else if (senhaDivergente()) {
                  <small class="pf-field-error">As senhas não conferem.</small>
                }
              </div>
            </div>

            <label class="pf-lgpd-check">
              <input type="checkbox" formControlName="consentimentoLgpd" />
              <span>
                Concordo com os
                <button type="button" class="pf-link-lgpd" (click)="abrirModalLgpd($event)">
                  Termos de Uso e Política de Privacidade (LGPD)
                </button>
                da PowerFitness.
              </span>
            </label>
            @if (campoInvalido(registerForm, 'consentimentoLgpd')) {
              <small class="pf-field-error pf-lgpd-error">
                É necessário aceitar os termos LGPD para concluir o cadastro.
              </small>
            }

            <button type="submit" class="pf-submit-btn" [disabled]="enviando()">
              {{ enviando() ? 'SALVANDO...' : 'FINALIZAR CADASTRO' }}
            </button>
          </form>
        }
      </div>
    </section>

    @if (modalLgpdAberto()) {
      <div class="pf-modal-backdrop" (click)="fecharModalLgpd()">
        <div class="pf-modal-card" role="dialog" aria-modal="true" aria-labelledby="lgpdTitle" (click)="$event.stopPropagation()">
          <div class="pf-modal-head">
            <h2 id="lgpdTitle">Termos de Uso e Política de Privacidade (LGPD)</h2>
            <button type="button" class="pf-modal-close" aria-label="Fechar modal" (click)="fecharModalLgpd()">✕</button>
          </div>
          <div class="pf-modal-body">
            <p>
              A <strong>PowerFitness</strong> trata seus dados pessoais em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).
            </p>
            <h3>1. Finalidade do tratamento</h3>
            <p>
              Utilizamos nome, CPF, e-mail, telefone e endereço para criação de conta, emissão fiscal, processamento de pedidos, logística de entrega e suporte.
            </p>
            <h3>2. Segurança e retenção</h3>
            <p>
              Senhas são armazenadas com hash seguro e o acesso administrativo é auditado. Os dados permanecem pelo período necessário ao cumprimento de obrigações legais e contratuais.
            </p>
            <h3>3. Seus direitos</h3>
            <p>
              Você pode solicitar confirmação de tratamento, correção de dados, portabilidade ou exclusão pelos canais oficiais da loja.
            </p>
          </div>
          <div class="pf-modal-footer">
            <button type="button" class="pf-modal-accept" (click)="aceitarTermosNoModal()">
              Aceitar e Fechar
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .pf-auth-wrap { min-height: calc(100vh - var(--pf-navbar-height)); display: grid; place-items: center; padding: 36px 16px; }
    .pf-auth-card {
      width: 100%; max-width: 620px; background: var(--pf-white); border: 1px solid var(--pf-border);
      border-radius: 24px; padding: 40px 36px; box-shadow: 0 20px 50px rgba(74, 17, 45, 0.05);
    }
    .pf-auth-logo {
      width: 48px; height: 48px; border-radius: 9999px; background: var(--pf-wine); color: var(--pf-rose);
      display: grid; place-items: center; margin: 0 auto 18px; font-weight: 700; font-size: 18px;
    }
    h1 { text-align: center; font-size: 28px; margin-bottom: 6px; }
    .pf-auth-sub { text-align: center; font-size: 13px; color: rgba(74,17,45,0.65); margin-bottom: 24px; }
    .pf-auth-switch {
      display: grid; grid-template-columns: 1fr 1fr; background: #FAF5F7; border: 1px solid var(--pf-border);
      border-radius: 9999px; padding: 4px; max-width: 340px; margin: 0 auto 28px;
      button {
        height: 36px; border-radius: 9999px; border: none; background: transparent;
        font-size: 13px; font-weight: 600; color: var(--pf-wine); cursor: pointer;
        &.active { background: var(--pf-plum); color: #fff; }
      }
    }
    .pf-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .pf-field {
      margin-bottom: 16px;
      label { display: block; font-size: 12.5px; font-weight: 600; margin-bottom: 6px; }
      input {
        width: 100%; height: 44px; border-radius: 12px; border: 1px solid #EBDCE3;
        background: #FFFDFE; padding: 0 14px; font-size: 13.5px; color: var(--pf-wine);
        &.is-invalid { border-color: #DC2626; background: #FEF2F2; }
      }
      &__top { display: flex; justify-content: space-between; align-items: center; }
    }
    .pf-field-error { display: block; color: #B91C1C; font-size: 11.5px; font-weight: 600; margin-top: 5px; }
    .pf-lgpd-error { margin-top: -12px; margin-bottom: 16px; }
    .pf-link-inline { background: none; border: none; color: var(--pf-rose); font-size: 12px; font-weight: 600; cursor: pointer; }
    .pf-link-lgpd {
      background: none; border: none; padding: 0; color: var(--pf-plum); font-weight: 700;
      text-decoration: underline; cursor: pointer; font-size: inherit;
    }
    .pf-lgpd-check {
      display: flex; align-items: flex-start; gap: 10px; font-size: 12px; color: rgba(74,17,45,0.75);
      margin: 8px 0 18px; cursor: pointer; line-height: 1.45;
      input { accent-color: var(--pf-plum); width: 16px; height: 16px; flex-shrink: 0; margin-top: 2px; }
    }
    .pf-submit-btn {
      width: 100%; height: 48px; border-radius: 9999px; border: none; background: var(--pf-wine);
      color: #fff; font-size: 12.5px; font-weight: 700; letter-spacing: 0.1em; cursor: pointer;
      &:disabled { opacity: 0.65; cursor: not-allowed; }
    }
    .pf-error-banner {
      background: #FEF2F2; color: #991B1B; border: 1px solid #FECACA;
      border-radius: 12px; padding: 10px 14px; font-size: 12.5px; margin-bottom: 16px;
    }
    .pf-modal-backdrop {
      position: fixed; inset: 0; z-index: 2000; background: rgba(36, 8, 22, 0.56);
      display: grid; place-items: center; padding: 16px;
    }
    .pf-modal-card {
      width: 100%; max-width: 560px; max-height: 85vh; background: #fff; border-radius: 22px;
      border: 1px solid var(--pf-border); display: flex; flex-direction: column; overflow: hidden;
      box-shadow: 0 24px 60px rgba(36, 8, 22, 0.25);
    }
    .pf-modal-head {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 18px 22px; border-bottom: 1px solid var(--pf-border);
      h2 { font-size: 17px; margin: 0; color: var(--pf-wine); }
    }
    .pf-modal-close {
      background: none; border: none; font-size: 18px; color: var(--pf-wine); cursor: pointer;
    }
    .pf-modal-body {
      padding: 20px 22px; overflow-y: auto; font-size: 13px; line-height: 1.6; color: rgba(74, 17, 45, 0.85);
      h3 { font-size: 14px; color: var(--pf-plum); margin: 14px 0 4px; }
      p { margin: 0 0 8px; }
    }
    .pf-modal-footer {
      padding: 14px 22px; border-top: 1px solid var(--pf-border); display: flex; justify-content: flex-end;
    }
    .pf-modal-accept {
      background: var(--pf-wine); color: #fff; border: none; border-radius: 9999px;
      padding: 10px 20px; font-size: 12px; font-weight: 700; cursor: pointer;
    }
    @media (max-width: 600px) { .pf-grid-2 { grid-template-columns: 1fr; } }
  `]
})
export class AuthPageComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  modo = signal<'login' | 'register'>('login');
  erroMsg = signal<string | null>(null);
  enviando = signal(false);
  modalLgpdAberto = signal(false);

  loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    senha: ['', Validators.required]
  });

  registerForm = this.fb.nonNullable.group(
    {
      nomeCompleto: ['', [Validators.required, Validators.minLength(3)]],
      cpf: ['', [Validators.required, cpfValidator()]],
      email: ['', [Validators.required, Validators.email]],
      telefone: ['', [Validators.required, telefoneValidator()]],
      dataNascimento: [''],
      senha: ['', [Validators.required, Validators.minLength(8)]],
      confirmacaoSenha: ['', Validators.required],
      consentimentoLgpd: [false, Validators.requiredTrue]
    },
    { validators: [senhaConfirmacaoValidator()] }
  );

  ngOnInit(): void {
    const mode = this.route.snapshot.data['mode'];
    if (mode === 'register') this.modo.set('register');
  }

  alternarModo(novoModo: 'login' | 'register'): void {
    this.erroMsg.set(null);
    this.modo.set(novoModo);
  }

  campoInvalido(form: AbstractControl, controlName: string): boolean {
  const ctrl = form.get(controlName);
    return Boolean(ctrl && ctrl.invalid && (ctrl.touched || ctrl.dirty));
  }
  senhaDivergente(): boolean {
    const confirmacao = this.registerForm.controls.confirmacaoSenha;
    return (
      this.registerForm.hasError('senhaDivergente') &&
      (confirmacao.touched || confirmacao.dirty)
    );
  }

  onCpfInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D+/g, '').slice(0, 11);
    const masked = this.formatarCpf(digits);
    this.registerForm.controls.cpf.setValue(masked, { emitEvent: false });
    input.value = masked;
  }

  onTelefoneInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D+/g, '').slice(0, 11);
    const masked = this.formatarTelefone(digits);
    this.registerForm.controls.telefone.setValue(masked, { emitEvent: false });
    input.value = masked;
  }

  abrirModalLgpd(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.modalLgpdAberto.set(true);
  }

  fecharModalLgpd(): void {
    this.modalLgpdAberto.set(false);
  }

  aceitarTermosNoModal(): void {
    this.registerForm.controls.consentimentoLgpd.setValue(true);
    this.registerForm.controls.consentimentoLgpd.markAsTouched();
    this.modalLgpdAberto.set(false);
  }

  submitLogin(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      this.erroMsg.set('Preencha um e-mail válido e a senha.');
      return;
    }

    this.erroMsg.set(null);
    this.enviando.set(true);

    this.authService.login(this.loginForm.getRawValue()).subscribe({
      next: (res) => {
        this.enviando.set(false);
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');

        if (res.tipoUsuario === 'ADMIN' || this.authService.isAdmin()) {
          this.router.navigate(['/admin/dashboard']);
          return;
        }

        const destinoCliente =
          returnUrl && !returnUrl.startsWith('/admin') ? returnUrl : '/minha-conta';
        this.router.navigateByUrl(destinoCliente);
      },
      error: (err: Error) => {
        this.enviando.set(false);
        this.erroMsg.set(err?.message || 'Credenciais inválidas');
      }
    });
  }

  submitRegister(): void {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      this.erroMsg.set(this.montarResumoErrosCadastro());
      return;
    }

    this.erroMsg.set(null);
    const val = this.registerForm.getRawValue();
    const payload = {
      ...val,
      cpf: val.cpf.replace(/\D+/g, ''),
      telefone: val.telefone.replace(/\D+/g, '')
    };

    this.enviando.set(true);
    this.authService.cadastrar(payload).subscribe({
      next: () => {
        this.enviando.set(false);
        this.modo.set('login');
        this.loginForm.patchValue({ email: val.email, senha: '' });
      },
      error: (err) => {
        this.enviando.set(false);
        this.erroMsg.set(err?.error?.message || err?.message || 'Não foi possível concluir o cadastro');
      }
    });
  }

  esqueciSenha(): void {
    this.erroMsg.set('Enviaremos as instruções de redefinição para o e-mail informado.');
  }

  private montarResumoErrosCadastro(): string {
    const pendencias: string[] = [];
    const c = this.registerForm.controls;

    if (c.nomeCompleto.invalid) pendencias.push('nome completo');
    if (c.cpf.invalid) pendencias.push('CPF válido');
    if (c.email.invalid) pendencias.push('e-mail válido');
    if (c.telefone.invalid) pendencias.push('telefone válido');
    if (c.senha.invalid) pendencias.push('senha com no mínimo 8 caracteres');
    if (c.confirmacaoSenha.invalid || this.registerForm.hasError('senhaDivergente')) {
      pendencias.push('confirmação de senha igual');
    }
    if (c.consentimentoLgpd.invalid) pendencias.push('aceite LGPD');

    return pendencias.length
      ? `Revise os campos: ${pendencias.join(', ')}.`
      : 'Revise os campos obrigatórios e o aceite da LGPD.';
  }

  private formatarCpf(digits: string): string {
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
  }

  private formatarTelefone(digits: string): string {
    if (digits.length <= 2) return digits ? `(${digits}` : '';
    const ddd = digits.slice(0, 2);
    const rest = digits.slice(2);
    if (rest.length <= 4) return `(${ddd}) ${rest}`;
    if (digits.length <= 10) return `(${ddd}) ${rest.slice(0, 4)}-${rest.slice(4)}`;
    return `(${ddd}) ${rest.slice(0, 5)}-${rest.slice(5, 9)}`;
  }
}