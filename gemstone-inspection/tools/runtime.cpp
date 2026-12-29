// The few C and C++ library functions the game needs, so no Emscripten is wanted. Mathematics comes from the page's Math.
#include <cstdarg>
#include <cstddef>
#include <cstdint>
#include <string>
#include <algorithm>
extern "C" {
extern unsigned char __heap_base;
static uintptr_t top = 0;
struct Block { size_t size; Block* next; };
static Block* bins[32];
static int BinOf(size_t n) { int b = 4; while (((size_t)1 << b) < n) b++; return b; }
void* malloc(size_t n)
{
	const int b = BinOf(n + 16); if (bins[b]) { Block* k = bins[b]; bins[b] = k->next; return (char*)k + 16; }
	if (!top) top = ((uintptr_t)&__heap_base + 15) & ~(uintptr_t)15;
	const uintptr_t at = top; top += (size_t)1 << b;
	const size_t have = __builtin_wasm_memory_size(0) << 16;
	if (top > have && __builtin_wasm_memory_grow(0, ((top - have) >> 16) + 16) == (size_t)-1) __builtin_trap();
	((Block*)at)->size = b; return (char*)at + 16;
}
void free(void* p) { if (!p) return; Block* k = (Block*)((char*)p - 16); const int b = (int)k->size; k->next = bins[b]; bins[b] = k; }
void abort() { __builtin_trap(); }
void* memcpy(void* d, const void* s, size_t n) { char* a = (char*)d; const char* b = (const char*)s; while (n--) *a++ = *b++; return d; }
void* memmove(void* d, const void* s, size_t n) { char* a = (char*)d; const char* b = (const char*)s; if (a < b) while (n--) *a++ = *b++; else while (n--) a[n] = b[n]; return d; }
void* memset(void* d, int c, size_t n) { char* a = (char*)d; while (n--) *a++ = (char)c; return d; }
int memcmp(const void* x, const void* y, size_t n) { const unsigned char *a = (const unsigned char*)x, *b = (const unsigned char*)y; for (; n--; a++, b++) if (*a != *b) return *a - *b; return 0; }
void* memchr(const void* x, int c, size_t n) { const unsigned char* a = (const unsigned char*)x; for (; n--; a++) if (*a == (unsigned char)c) return (void*)a; return nullptr; }
size_t strlen(const char* s) { size_t n = 0; while (s[n]) n++; return n; }
int __cxa_atexit(void (*)(void*), void*, void*) { return 0; }
void __cxa_pure_virtual() { __builtin_trap(); }

#define JS(name) __attribute__((import_module("env"), import_name(#name))) double js_##name
JS(sin)(double); JS(cos)(double); JS(tan)(double); JS(asin)(double); JS(acos)(double); JS(exp)(double); JS(log)(double); JS(atan2)(double, double); JS(pow)(double, double);
float sinf(float x) { return (float)js_sin(x); } float cosf(float x) { return (float)js_cos(x); } float tanf(float x) { return (float)js_tan(x); }
float asinf(float x) { return (float)js_asin(x); } float acosf(float x) { return (float)js_acos(x); } float expf(float x) { return (float)js_exp(x); }
float logf(float x) { return (float)js_log(x); } float atan2f(float y, float x) { return (float)js_atan2(y, x); } float powf(float a, float b) { return (float)js_pow(a, b); }
double sin(double x) { return js_sin(x); } double cos(double x) { return js_cos(x); } double exp(double x) { return js_exp(x); } double log(double x) { return js_log(x); } double pow(double a, double b) { return js_pow(a, b); }

// %d, %s, %% and %.Nf only: all the game uses
int snprintf(char* out, size_t room, const char* f, ...)
{
	va_list a; va_start(a, f); size_t n = 0; auto put = [&](char c) { if (n + 1 < room) out[n] = c; n++; };
	auto whole = [&](unsigned long long v, int least) { char t[24]; int k = 0; do { t[k++] = (char)('0' + v % 10); v /= 10; } while (v || k < least); while (k--) put(t[k]); };
	for (; *f; f++)
	{
		if (*f != '%') { put(*f); continue; }
		f++; int places = 6; if (*f == '.') { places = 0; for (f++; *f >= '0' && *f <= '9'; f++) places = places * 10 + *f - '0'; }
		if (*f == 'd') { long long v = va_arg(a, int); if (v < 0) { put('-'); v = -v; } whole((unsigned long long)v, 1); }
		else if (*f == 's') { const char* s = va_arg(a, const char*); while (*s) put(*s++); }
		else if (*f == 'f') { double v = va_arg(a, double); if (v < 0) { put('-'); v = -v; } double p = 1; for (int i = 0; i < places; i++) p *= 10; const unsigned long long q = (unsigned long long)(v * p + 0.5), m = (unsigned long long)p; whole(q / m, 1); if (places) { put('.'); whole(q % m, places); } }
		else if (*f == '%') put('%');
		else __builtin_trap();
	}
	va_end(a); if (room) out[n < room ? n : room - 1] = 0; return (int)n;
}
}
void* operator new(size_t n) { return malloc(n); }
void* operator new[](size_t n) { return malloc(n); }
void operator delete(void* p) noexcept { free(p); }
void operator delete[](void* p) noexcept { free(p); }
void operator delete(void* p, size_t) noexcept { free(p); }
void operator delete[](void* p, size_t) noexcept { free(p); }
_LIBCPP_BEGIN_NAMESPACE_STD
[[noreturn]] void __libcpp_verbose_abort(const char*, ...) { __builtin_trap(); }
template class basic_string<char>;
_LIBCPP_END_NAMESPACE_STD
// The one library sort the game calls: eight floats, in GemPick.h. libc++ keeps it in its own library, so it is supplied here under that name.
extern "C" void SortFloats(float* a, float* b, void*) __asm__("_ZNSt6__ndk16__sortIRNS_6__lessIffEEPfEEvT0_S5_T_");
extern "C" void SortFloats(float* a, float* b, void*) { for (float* i = a; i != b; i++) for (float* k = i; k != a && *k < k[-1]; k--) { const float t = *k; *k = k[-1]; k[-1] = t; } }
