#!/usr/bin/env python3
"""Generates ios/TrueSBL.xcodeproj/project.pbxproj from the files on disk.

Run it again after adding or removing Swift files:  python3 ios/scripts/gen_xcodeproj.py
(Or just add files in Xcode as usual; this script is only how the project was first made.)
Two targets: the TrueSBL app, and TrueSBLWidgets (Live Activity extension) embedded in it.
Files in Shared/ are compiled into both.
"""
import hashlib
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # ios/
DEPLOY = "17.0"


def oid(*parts):
    return hashlib.md5("|".join(parts).encode()).hexdigest()[:24].upper()


def q(s):
    safe = all(c.isalnum() or c in "._/" for c in s) and s != ""
    return s if safe else '"' + s.replace('\\', '\\\\').replace('"', '\\"') + '"'


def swift_files(folder):
    out = []
    for dp, dn, fn in os.walk(os.path.join(ROOT, folder)):
        dn.sort()
        for f in sorted(fn):
            if f.endswith(".swift"):
                out.append(os.path.relpath(os.path.join(dp, f), ROOT))
    return out


app_src = swift_files("TrueSBL")
shared_src = swift_files("Shared")
widget_src = swift_files("TrueSBLWidgets")

objs = {}  # id -> (isa, dict)
order = []


def add(id_, isa, fields):
    objs[id_] = (isa, fields)
    order.append(id_)
    return id_


# file references
file_ref = {}
for path in app_src + shared_src + widget_src:
    file_ref[path] = add(oid("ref", path), "PBXFileReference", {
        "lastKnownFileType": "sourcecode.swift", "path": q(os.path.basename(path)), "sourceTree": '"<group>"'})
for path, t in [("TrueSBL/Assets.xcassets", "folder.assetcatalog"), ("TrueSBL/Info.plist", "text.plist.xml"),
                ("TrueSBLWidgets/Info.plist", "text.plist.xml"), ("Config/Signing.xcconfig", "text.xcconfig"),
                ("TrueSBL/TrueSBL-Health.entitlements", "text.plist.entitlements")]:
    file_ref[path] = add(oid("ref", path), "PBXFileReference", {
        "lastKnownFileType": t, "path": q(os.path.basename(path)), "sourceTree": '"<group>"'})
app_product = add(oid("product", "app"), "PBXFileReference", {
    "explicitFileType": "wrapper.application", "includeInIndex": "0", "path": "TrueSBL.app", "sourceTree": "BUILT_PRODUCTS_DIR"})
ext_product = add(oid("product", "ext"), "PBXFileReference", {
    "explicitFileType": '"wrapper.app-extension"', "includeInIndex": "0", "path": "TrueSBLWidgetsExtension.appex", "sourceTree": "BUILT_PRODUCTS_DIR"})

# groups (mirror folders)
groups = {}


def group_for(folder):
    if folder in groups:
        return groups[folder]
    gid = oid("group", folder)
    groups[folder] = gid
    add(gid, "PBXGroup", {"children": [], "path": q(os.path.basename(folder)), "sourceTree": '"<group>"'})
    parent = os.path.dirname(folder)
    if parent:
        objs[group_for(parent)][1]["children"].append(gid)
    return gid


main_group = add(oid("group", "<main>"), "PBXGroup", {"children": [], "sourceTree": '"<group>"'})
for path in file_ref:
    objs[group_for(os.path.dirname(path))][1]["children"].append(file_ref[path])
for top in ["TrueSBL", "Shared", "TrueSBLWidgets", "Config"]:
    objs[main_group][1]["children"].append(groups[top])
products_group = add(oid("group", "Products"), "PBXGroup", {"children": [app_product, ext_product], "name": "Products", "sourceTree": '"<group>"'})
objs[main_group][1]["children"].append(products_group)


def build_file(target, ref, extra=None):
    f = {"fileRef": ref}
    if extra:
        f.update(extra)
    return add(oid("bf", target, ref), "PBXBuildFile", f)


# app phases
app_sources = add(oid("phase", "app", "src"), "PBXSourcesBuildPhase", {
    "buildActionMask": "2147483647", "files": [build_file("app", file_ref[p]) for p in app_src + shared_src], "runOnlyForDeploymentPostprocessing": "0"})
app_frameworks = add(oid("phase", "app", "fw"), "PBXFrameworksBuildPhase", {"buildActionMask": "2147483647", "files": [], "runOnlyForDeploymentPostprocessing": "0"})
app_resources = add(oid("phase", "app", "res"), "PBXResourcesBuildPhase", {
    "buildActionMask": "2147483647", "files": [build_file("app", file_ref["TrueSBL/Assets.xcassets"])], "runOnlyForDeploymentPostprocessing": "0"})
embed = add(oid("phase", "app", "embed"), "PBXCopyFilesBuildPhase", {
    "buildActionMask": "2147483647", "dstPath": '""', "dstSubfolderSpec": "13",
    "files": [build_file("embed", ext_product, {"settings": "{ATTRIBUTES = (RemoveHeadersOnCopy, ); }"})],
    "name": '"Embed Foundation Extensions"', "runOnlyForDeploymentPostprocessing": "0"})

# extension phases
ext_sources = add(oid("phase", "ext", "src"), "PBXSourcesBuildPhase", {
    "buildActionMask": "2147483647", "files": [build_file("ext", file_ref[p]) for p in widget_src + shared_src], "runOnlyForDeploymentPostprocessing": "0"})
ext_frameworks = add(oid("phase", "ext", "fw"), "PBXFrameworksBuildPhase", {"buildActionMask": "2147483647", "files": [], "runOnlyForDeploymentPostprocessing": "0"})
ext_resources = add(oid("phase", "ext", "res"), "PBXResourcesBuildPhase", {"buildActionMask": "2147483647", "files": [], "runOnlyForDeploymentPostprocessing": "0"})

project_id = oid("project")
ext_target_id = oid("target", "ext")
app_target_id = oid("target", "app")

proxy = add(oid("proxy"), "PBXContainerItemProxy", {
    "containerPortal": project_id, "proxyType": "1", "remoteGlobalIDString": ext_target_id, "remoteInfo": "TrueSBLWidgetsExtension"})
dep = add(oid("dep"), "PBXTargetDependency", {"target": ext_target_id, "targetProxy": proxy})

common_project = {
    "ALWAYS_SEARCH_USER_PATHS": "NO",
    "ASSETCATALOG_COMPILER_GENERATE_SWIFT_ASSET_SYMBOL_EXTENSIONS": "YES",
    "CLANG_ANALYZER_NONNULL": "YES",
    "CLANG_CXX_LANGUAGE_STANDARD": '"gnu++20"',
    "CLANG_ENABLE_MODULES": "YES",
    "CLANG_ENABLE_OBJC_ARC": "YES",
    "COPY_PHASE_STRIP": "NO",
    "ENABLE_STRICT_OBJC_MSGSEND": "YES",
    "ENABLE_USER_SCRIPT_SANDBOXING": "YES",
    "GCC_C_LANGUAGE_STANDARD": "gnu17",
    "GCC_NO_COMMON_BLOCKS": "YES",
    "IPHONEOS_DEPLOYMENT_TARGET": DEPLOY,
    "LOCALIZATION_PREFERS_STRING_CATALOGS": "YES",
    "MTL_FAST_MATH": "YES",
    "SDKROOT": "iphoneos",
    "SWIFT_VERSION": "5.0",
}
debug_project = dict(common_project, **{
    "DEBUG_INFORMATION_FORMAT": "dwarf",
    "ENABLE_TESTABILITY": "YES",
    "GCC_DYNAMIC_NO_PIC": "NO",
    "GCC_OPTIMIZATION_LEVEL": "0",
    "GCC_PREPROCESSOR_DEFINITIONS": '("DEBUG=1", "$(inherited)", )',
    "MTL_ENABLE_DEBUG_INFO": "INCLUDE_SOURCE",
    "ONLY_ACTIVE_ARCH": "YES",
    "SWIFT_ACTIVE_COMPILATION_CONDITIONS": '"DEBUG $(inherited)"',
    "SWIFT_OPTIMIZATION_LEVEL": '"-Onone"',
})
release_project = dict(common_project, **{
    "DEBUG_INFORMATION_FORMAT": '"dwarf-with-dsym"',
    "ENABLE_NS_ASSERTIONS": "NO",
    "MTL_ENABLE_DEBUG_INFO": "NO",
    "SWIFT_COMPILATION_MODE": "wholemodule",
    "VALIDATE_PRODUCT": "YES",
})
app_settings = {
    "ASSETCATALOG_COMPILER_APPICON_NAME": "AppIcon",
    "ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME": "AccentColor",
    "CODE_SIGN_ENTITLEMENTS": '"$(TRUESBL_APP_ENTITLEMENTS)"',
    "CODE_SIGN_STYLE": "Automatic",
    "CURRENT_PROJECT_VERSION": "1",
    "ENABLE_PREVIEWS": "YES",
    "GENERATE_INFOPLIST_FILE": "YES",
    "INFOPLIST_FILE": "TrueSBL/Info.plist",
    "INFOPLIST_KEY_CFBundleDisplayName": '"True SBL"',
    "INFOPLIST_KEY_UIApplicationSupportsIndirectInputEvents": "YES",
    "LD_RUNPATH_SEARCH_PATHS": '("$(inherited)", "@executable_path/Frameworks", )',
    "MARKETING_VERSION": "1.0",
    "PRODUCT_BUNDLE_IDENTIFIER": '"$(APP_BUNDLE_ID)"',
    "PRODUCT_NAME": '"$(TARGET_NAME)"',
    "SUPPORTS_MACCATALYST": "NO",
    "SWIFT_EMIT_LOC_STRINGS": "YES",
    "TARGETED_DEVICE_FAMILY": "1",
}
ext_settings = {
    "CODE_SIGN_STYLE": "Automatic",
    "CURRENT_PROJECT_VERSION": "1",
    "GENERATE_INFOPLIST_FILE": "YES",
    "INFOPLIST_FILE": "TrueSBLWidgets/Info.plist",
    "INFOPLIST_KEY_CFBundleDisplayName": '"True SBL Workout"',
    "LD_RUNPATH_SEARCH_PATHS": '("$(inherited)", "@executable_path/Frameworks", "@executable_path/../../Frameworks", )',
    "MARKETING_VERSION": "1.0",
    "PRODUCT_BUNDLE_IDENTIFIER": '"$(APP_BUNDLE_ID).widgets"',
    "PRODUCT_NAME": '"$(TARGET_NAME)"',
    "SKIP_INSTALL": "YES",
    "SWIFT_ACTIVE_COMPILATION_CONDITIONS": '"$(inherited) WIDGET_EXTENSION"',
    "SWIFT_EMIT_LOC_STRINGS": "YES",
    "TARGETED_DEVICE_FAMILY": "1",
}


def config_list(name, debug, release, base=None):
    cfgs = []
    for cname, settings in (("Debug", debug), ("Release", release)):
        f = {"buildSettings": settings, "name": cname}
        if base:
            f["baseConfigurationReference"] = base
        cfgs.append(add(oid("cfg", name, cname), "XCBuildConfiguration", f))
    return add(oid("cfglist", name), "XCConfigurationList", {
        "buildConfigurations": cfgs, "defaultConfigurationIsVisible": "0", "defaultConfigurationName": "Release"})


proj_cfg = config_list("project", debug_project, release_project, base=file_ref["Config/Signing.xcconfig"])
app_cfg = config_list("app", app_settings, app_settings)
ext_cfg = config_list("ext", ext_settings, ext_settings)

add(ext_target_id, "PBXNativeTarget", {
    "buildConfigurationList": ext_cfg, "buildPhases": [ext_sources, ext_frameworks, ext_resources], "buildRules": [],
    "dependencies": [], "name": "TrueSBLWidgetsExtension", "productName": "TrueSBLWidgetsExtension",
    "productReference": ext_product, "productType": '"com.apple.product-type.app-extension"'})
add(app_target_id, "PBXNativeTarget", {
    "buildConfigurationList": app_cfg, "buildPhases": [app_sources, app_frameworks, app_resources, embed], "buildRules": [],
    "dependencies": [dep], "name": "TrueSBL", "productName": "TrueSBL",
    "productReference": app_product, "productType": '"com.apple.product-type.application"'})
add(project_id, "PBXProject", {
    "attributes": '{BuildIndependentTargetsInParallel = 1; LastSwiftUpdateCheck = 1600; LastUpgradeCheck = 1600; '
                  'TargetAttributes = {' + app_target_id + ' = {CreatedOnToolsVersion = 16.0; }; ' + ext_target_id + ' = {CreatedOnToolsVersion = 16.0; }; }; }',
    "buildConfigurationList": proj_cfg, "compatibilityVersion": '"Xcode 14.0"', "developmentRegion": "en",
    "hasScannedForEncodings": "0", "knownRegions": ["en", "Base"], "mainGroup": main_group,
    "productRefGroup": products_group, "projectDirPath": '""', "projectRoot": '""',
    "targets": [app_target_id, ext_target_id]})


def render_value(v, indent):
    pad = "\t" * indent
    if isinstance(v, list):
        if not v:
            return "(\n" + pad + ")"
        return "(\n" + "".join(pad + "\t" + render_value(x, indent + 1) + ",\n" for x in v) + pad + ")"
    if isinstance(v, dict):
        return "{\n" + "".join(pad + "\t" + k + " = " + render_value(v[k], indent + 1) + ";\n" for k in sorted(v)) + pad + "}"
    return str(v)


lines = ["// !$*UTF8*$!", "{", "\tarchiveVersion = 1;", "\tclasses = {", "\t};", "\tobjectVersion = 56;", "\tobjects = {", ""]
for isa in sorted({objs[i][0] for i in order}):
    lines.append("/* Begin " + isa + " section */")
    for i in sorted(x for x in order if objs[x][0] == isa):
        fields = dict(objs[i][1])
        body = "isa = " + isa + "; " if isa in ("PBXBuildFile", "PBXFileReference") else None
        if body is not None:
            inner = "".join(k + " = " + render_value(fields[k], 0) + "; " for k in sorted(fields))
            lines.append("\t\t" + i + " = {" + body + inner + "};")
        else:
            fields["isa"] = isa
            lines.append("\t\t" + i + " = " + render_value(dict(sorted(fields.items(), key=lambda kv: (kv[0] != "isa", kv[0]))), 2).replace("{\n", "{\n", 1) + ";")
    lines.append("/* End " + isa + " section */")
    lines.append("")
lines += ["\t};", "\trootObject = " + project_id + ";", "}", ""]

out_dir = os.path.join(ROOT, "TrueSBL.xcodeproj")
os.makedirs(out_dir, exist_ok=True)
with open(os.path.join(out_dir, "project.pbxproj"), "w") as f:
    f.write("\n".join(lines))
print("wrote", os.path.join(out_dir, "project.pbxproj"), "-", len(app_src), "app,", len(shared_src), "shared,", len(widget_src), "widget files")
