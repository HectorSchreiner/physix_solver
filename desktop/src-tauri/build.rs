fn main() {
    println!("cargo:rerun-if-env-changed=PHYSIX_XDG_DATA_DIRS");
    tauri_build::build()
}
