// Analyzer v2, "Which code is analysed, and what N is" (docs/COMPLEXITY.md).
import { describe, expect, it } from 'vitest';
import { parseProgram } from '../playground/parser';
import { analyzeSource } from './analyze';
import { chooseFocus, sizeRoles } from './roles';

const roles = (code: string, fn?: string) => {
  const p = parseProgram(code);
  return sizeRoles(p.functions.find((f) => f.name === (fn ?? p.functions[0]?.name)) as NonNullable<(typeof p.functions)[number]>);
};

describe('focus function', () => {
  const bs = 'int binarySearch(int arr[], int n, int target){ int low=0, high=n-1; while(low<=high){ int mid=low+(high-low)/2; if(arr[mid]==target){ return mid; } else if(arr[mid]<target){ low=mid+1; } else { high=mid-1; } } return -1; }\nint main(){ int arr[] = {10, 20, 30}; cout << binarySearch(arr, 3, 20); return 0; }';
  it('never main when an algorithm function exists; main gets a note', () => {
    const f = chooseFocus(parseProgram(bs));
    expect(f.focus).toBe('binarySearch');
    expect(f.mainNote).toBe("`main` only sets up fixed example data and calls `binarySearch`. Its own time is constant; the complexity that matters is `binarySearch`'s.");
  });
  it('the function picked in the dropdown, unless it is main', () => {
    expect(chooseFocus(parseProgram(bs), 'binarySearch').focus).toBe('binarySearch');
    expect(chooseFocus(parseProgram(bs), 'main').focus).toBe('binarySearch');
  });
  it('without main: the function no other one calls (countPrimes, not isPrime)', () => {
    const code = 'bool isPrime(int x){ for(int d=2; d*d<=x; d++){ if(x%d==0){ return false; } } return x>=2; }\nint countPrimes(int n){ int c=0; for(int i=1;i<=n;i++){ if(isPrime(i)){ c++; } } return c; }';
    expect(chooseFocus(parseProgram(code)).focus).toBe('countPrimes');
  });
  it('only main with fixed data: no focus, O(1), "the input is fixed"', () => {
    const a = analyzeSource('int main(){ int s=0; for(int i=0;i<100;i++){ s+=i; } cout << s; return 0; }');
    expect(a.focus).toBeNull();
    expect(a.time.text).toBe('O(1)');
    expect(a.time.detail).toBe('The input is fixed: nothing grows, so there is no N.');
  });
});

describe('size inputs by role, not by name', () => {
  it('an array length named anything; a search key is a value', () => {
    const r = roles('int find(int a[], int size, int key){ for(int i=0;i<size;i++){ if(a[i]==key){ return i; } } return -1; }');
    expect(r.sizes).toEqual(['size']);
    expect(r.letters.get('size')).toBe('N');
    expect(r.values).toEqual(['key']);
    expect(r.describe).toEqual(['N = size (the number of elements in a)']);
  });
  it('a range lo…hi: the size is hi − lo + 1', () => {
    const r = roles('int bs(int arr[], int lo, int hi, int t){ if(lo>hi){ return -1; } int mid=lo+(hi-lo)/2; if(arr[mid]==t){ return mid; } if(arr[mid]<t){ return bs(arr, mid+1, hi, t); } return bs(arr, lo, mid-1, t); }');
    expect(r.range).toEqual({ lo: 'lo', hi: 'hi' });
    expect(r.sizes).toEqual(['hi']);
    expect(r.describe).toEqual(['N = hi − lo + 1 (the size of the range)']);
  });
  it('k bounds a loop over the array of length n: k ≤ n, not a size', () => {
    const r = roles('int w(int a[], int n, int k){ int s=0; for(int i=0;i<k;i++){ s+=a[i]; } for(int i=k;i<n;i++){ s+=a[i]-a[i-k]; } return s; }');
    expect(r.sizes).toEqual(['n']);
    expect(r.bounded.get('k')).toBe('n');
  });
  it('two arrays with their own lengths: N and M', () => {
    const r = roles('void mergeTwo(int a[], int n, int b[], int m, int out[]){ int i=0, j=0, k=0; while(i<n && j<m){ if(a[i]<=b[j]){ out[k++]=a[i++]; } else { out[k++]=b[j++]; } } }');
    expect(r.sizes).toEqual(['n', 'm']);
    expect([r.letters.get('n'), r.letters.get('m')]).toEqual(['N', 'M']);
  });
  it('the base of a power is a value; the exponent that halves is the size', () => {
    const r = roles('long power(long a, int n){ long res=1; while(n>0){ if(n%2==1){ res=res*a; } a=a*a; n=n/2; } return res; }');
    expect(r.sizes).toEqual(['n']);
  });
});
