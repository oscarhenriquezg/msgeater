// Incluido dentro de Contents/MacOS. Sólo permite elegir la app que lo contiene.
#import <AppKit/AppKit.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>

int main(int argc, const char *argv[]) {
  @autoreleasepool {
    if (argc != 3) return 2;
    NSString *ext = [NSString stringWithUTF8String:argv[2]];
    if (![@[@"msg", @"eml", @"emlx"] containsObject:ext]) return 2;
    UTType *type = [UTType typeWithFilenameExtension:ext];
    if (!type) return 3;
    NSURL *bundle = [NSURL fileURLWithPath:NSProcessInfo.processInfo.arguments.firstObject];
    for (int i = 0; i < 3; i++) bundle = bundle.URLByDeletingLastPathComponent;
    NSString *identifier = [NSBundle bundleWithURL:bundle].bundleIdentifier;
    if (![@[@"io.github.oscarhenriquez.msgeater", @"io.github.oscarhenriquez.msgeater.light"] containsObject:identifier]) return 4;
    NSWorkspace *workspace = NSWorkspace.sharedWorkspace;
    if (strcmp(argv[1], "--set") == 0) {
      [workspace setDefaultApplicationAtURL:bundle toOpenContentType:type completionHandler:^(NSError *error) {
        exit(error ? 5 : 0);
      }];
      dispatch_main();
    }
    if (strcmp(argv[1], "--check") != 0) return 2;
    NSURL *current = [workspace URLForApplicationToOpenContentType:type];
    if (!current) return 1;
    return [[NSBundle bundleWithURL:current].bundleIdentifier isEqualToString:identifier] ? 0 : 1;
  }
}
