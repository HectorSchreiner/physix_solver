{
  description = "physix solver dev shell";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  outputs = { nixpkgs, ... }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" ];
      forAll = f: nixpkgs.lib.genAttrs systems (s: f nixpkgs.legacyPackages.${s});
    in {
      devShells = forAll (pkgs: {
        default = pkgs.mkShell {
          # chromium: scripts/ui_check.py drives it; the rest builds the Tauri desktop app (desktop/)
          nativeBuildInputs = with pkgs; [ pkg-config cargo-tauri ];
          buildInputs = with pkgs; [ webkitgtk_4_1 libsoup_3 gtk3 glib glib-networking openssl librsvg gsettings-desktop-schemas ];
          packages = with pkgs; [ python312 uv nodejs poppler-utils chromium rustc cargo ];
          shellHook = ''
            export GIO_MODULE_DIR=${pkgs.glib-networking}/lib/gio/modules/
            # GTK's file chooser needs its GSettings schemas; the desktop app builds these paths in (main.rs)
            export PHYSIX_XDG_DATA_DIRS=${pkgs.gsettings-desktop-schemas}/share/gsettings-schemas/${pkgs.gsettings-desktop-schemas.name}:${pkgs.gtk3}/share/gsettings-schemas/${pkgs.gtk3.name}
          '';
        };
      });
    };
}
