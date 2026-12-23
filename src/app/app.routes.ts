import { Routes } from '@angular/router';
import { HomeComponent } from './features/store/home/home.component';
import { CatalogComponent } from './features/store/catalog/catalog.component';
import { ProductDetailComponent } from './features/store/product-detail/product-detail.component';
import { AuthPageComponent } from './features/store/auth/auth-page.component';
import { CheckoutStepperComponent } from './features/store/cart-checkout/checkout-stepper.component';
import { AccountPageComponent } from './features/store/account/account-page.component';
import { authGuard } from './core/guards/auth.guard';
import { AdminLayoutComponent } from './features/store/admin/layout/admin-layout.component';
import { AdminDashboardComponent } from './features/store/admin/dashboard/admin-dashboard.component';
import { AdminProductsComponent } from './features/store/admin/products/admin-products.component';
import { AdminInventoryComponent } from './features/store/admin/inventory/admin-inventory.component';
import { AdminOrdersComponent } from './features/store/admin/orders/admin-orders.component';
import { AdminCustomersComponent } from './features/store/admin/customers/admin-customers.component';
import { AdminCouponsComponent } from './features/store/admin/coupons/admin-coupons.component';
import { AdminReportsComponent } from './features/store/admin/reports/admin-reports.component';
import { AdminPermissionsComponent } from './features/store/admin/permissions/admin-permissions.component';

export const routes: Routes = [
  { path: '', component: HomeComponent },
  { path: 'catalogo', component: CatalogComponent },
  { path: 'catalogo/:categoriaSlug', component: CatalogComponent },
  { path: 'produto/:slug', component: ProductDetailComponent },
  { path: 'login', component: AuthPageComponent, data: { mode: 'login' } },
  { path: 'cadastro', component: AuthPageComponent, data: { mode: 'register' } },
  { path: 'sacola', component: CheckoutStepperComponent, data: { step: 1 } },
  { path: 'checkout', component: CheckoutStepperComponent, canActivate: [authGuard] },
  { path: 'minha-conta', component: AccountPageComponent, canActivate: [authGuard] },
  { path: 'minha-conta/:tab', component: AccountPageComponent, canActivate: [authGuard] },
  { path: 'sacola', component: CheckoutStepperComponent, data: { step: 1 } },
  { path: 'checkout', component: CheckoutStepperComponent, canActivate: [authGuard] },
  { path: 'checkout/retorno', component: CheckoutStepperComponent },
  { path: 'checkout/sucesso', component: CheckoutStepperComponent },
  {
    path: 'admin',
    component: AdminLayoutComponent,
    // canActivate: [authGuard, adminGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: AdminDashboardComponent },
      { path: 'produtos', component: AdminProductsComponent },
      { path: 'estoque', component: AdminInventoryComponent },
      { path: 'pedidos', component: AdminOrdersComponent },
      { path: 'clientes', component: AdminCustomersComponent },
      { path: 'cupons', component: AdminCouponsComponent },
      { path: 'relatorios', component: AdminReportsComponent },
      { path: 'permissoes', component: AdminPermissionsComponent }
    ]
  },
  { path: '**', redirectTo: '' }
];