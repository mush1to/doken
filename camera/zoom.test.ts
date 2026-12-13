import { describe, expect, it } from '@jest/globals';
import { ZOOM_MAX, ZOOM_MIN, classifyZoomFailure, getPinchZoom, getZoomBounds } from './zoom';

describe('カメラの倍率範囲', () => {
  it('端末の対応範囲と1〜3倍の交差を返し、交差しない範囲は1倍に固定する', () => {
    expect(getZoomBounds(undefined)).toEqual({ min: ZOOM_MIN, max: ZOOM_MAX });
    expect(getZoomBounds({ minZoom: 2, maxZoom: 5 })).toEqual({ min: 2, max: ZOOM_MAX });
    expect(getZoomBounds({ minZoom: 0.5, maxZoom: 2 })).toEqual({ min: ZOOM_MIN, max: 2 });
    expect(getZoomBounds({ minZoom: 4, maxZoom: 8 })).toEqual({ min: ZOOM_MIN, max: ZOOM_MIN });
    expect(getZoomBounds({ minZoom: Number.NaN, maxZoom: 0 })).toEqual({
      min: ZOOM_MIN,
      max: ZOOM_MAX,
    });
  });
});

describe('ピンチによる倍率の変更', () => {
  it('距離の比で倍率を変え、常に範囲内へ収め、基準距離が0なら元の倍率を範囲内へ収める', () => {
    const bounds = { min: 1, max: 3 };

    expect(getPinchZoom(1, 100, 200, bounds)).toBe(2);
    expect(getPinchZoom(2, 100, 50, bounds)).toBe(1);
    expect(getPinchZoom(1, 100, 1000, bounds)).toBe(3);
    expect(getPinchZoom(3, 100, 10, bounds)).toBe(1);
    expect(getPinchZoom(2, 0, 300, bounds)).toBe(2);
    expect(getPinchZoom(5, 0, 300, bounds)).toBe(3);
    expect(getPinchZoom(1, Number.NaN, 300, bounds)).toBe(1);
  });
});

describe('倍率変更失敗の分類', () => {
  it('range を cancel より優先し、大文字小文字に依存せず、どちらでもない失敗は unknown にする', () => {
    expect(classifyZoomFailure(new Error('requested zoom is out of RANGE'))).toBe('range');
    expect(classifyZoomFailure('session cancelled because the range is invalid')).toBe('range');
    expect(classifyZoomFailure(new Error('session is NOT ACTIVE'))).toBe('cancelled');
    expect(classifyZoomFailure(new Error('capture session closed'))).toBe('cancelled');
    expect(classifyZoomFailure(new Error('unexpected failure'))).toBe('unknown');
    expect(classifyZoomFailure(null)).toBe('unknown');
  });
});
