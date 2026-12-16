#!/usr/bin/perl
# Genera las dos fichas de matrícula a partir de la plantilla.
# Uso (desde la carpeta archiff-formularios):  perl _fuentes/generar-matricula.pl
use strict; use warnings;

# ---- Ajustes que se pueden cambiar ----
my $SCRIPT_URL      = 'https://script.google.com/macros/s/AKfycbxt6tvqY9iqWU-D3qNr71plCSBUvFTwqCwrxcx9dQDPT0c0M4g2aO5tytvMxU_Z4FvukA/exec';      # URL de la aplicación web de Apps Script (la pasa Vero)
my $SUBSCRIPTION_ID = '155964750';  # ID del tipo de suscripción "Marketing Information" en HubSpot
my %VERSIONES = (
  'matricula/index.html'            => { precio => 3357, early => 'false', badge => '' },
  'matricula/early-bird/index.html' => { precio => 2857, early => 'true',  badge => '<span class="badge solid">Precio con inscripción anticipada</span>' },
);
# ---------------------------------------

sub leer { my $f = shift; open my $h, '<:raw', $f or die "No puedo leer $f: $!"; local $/; my $c = <$h>; close $h; return $c; }
my $plantilla = leer('_fuentes/matricula-plantilla.html');
my $logo = leer('_fuentes/logo-datauri.txt'); $logo =~ s/\s+$//;
my $contrato = leer('_fuentes/contrato.html'); $contrato =~ s/<!--.*?-->\s*//s; $contrato =~ s/\s+$//;
# El script de Google lee el contrato publicado aquí para generar el PDF firmado
open my $ct, '>:raw', 'matricula/contrato.html' or die "No puedo escribir matricula/contrato.html: $!"; print $ct $contrato; close $ct;
print "Generado matricula/contrato.html\n";

for my $destino (sort keys %VERSIONES) {
  my $v = $VERSIONES{$destino};
  my $h = $plantilla;
  $h =~ s/__LOGO__/$logo/g;
  $h =~ s/__CONTRATO__/$contrato/g;
  $h =~ s/__BADGE_EARLY__/$v->{badge}/g;
  $h =~ s/__PRECIO__/$v->{precio}/g;
  $h =~ s/__EARLY__/$v->{early}/g;
  $h =~ s/__SUBSCRIPTION__/$SUBSCRIPTION_ID/g;
  $h =~ s/__SCRIPT_URL__/$SCRIPT_URL/g;
  die "Quedan huecos sin rellenar en $destino\n" if $h =~ /__[A-Z_]+__/;
  open my $out, '>:raw', $destino or die "No puedo escribir $destino: $!"; print $out $h; close $out;
  print "Generado $destino\n";
}
