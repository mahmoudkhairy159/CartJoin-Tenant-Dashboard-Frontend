import { TestBed } from '@angular/core/testing';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { ChartRendererComponent } from './chart-renderer.component';

const { render, destroy } = vi.hoisted(() => ({ render: vi.fn(), destroy: vi.fn() }));

vi.mock('apexcharts/client', () => ({
  default: class {
    render = render;
    destroy = destroy;
  },
}));

describe('ChartRendererComponent', () => {
  let intersect: (visible: boolean) => void;
  const disconnect = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    render.mockResolvedValue(undefined);
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        disconnect = disconnect;
        observe(): void {}
        constructor(callback: IntersectionObserverCallback) {
          intersect = (visible) =>
            callback(
              [{ isIntersecting: visible } as IntersectionObserverEntry],
              this as unknown as IntersectionObserver,
            );
        }
      },
    );
    TestBed.configureTestingModule({ providers: [provideTranslateStub()] });
  });

  afterEach(() => vi.unstubAllGlobals());

  function mount() {
    const fixture = TestBed.createComponent(ChartRendererComponent);
    fixture.componentRef.setInput('options', { chart: { type: 'line', height: 320 } });
    fixture.detectChanges();
    TestBed.tick();
    return fixture;
  }

  it('reserves space and renders the current options only after becoming visible', async () => {
    const fixture = mount();
    expect(fixture.nativeElement.firstElementChild.style.minHeight).toBe('320px');
    intersect(false);
    fixture.detectChanges();
    expect(render).not.toHaveBeenCalled();
    intersect(true);
    fixture.detectChanges();
    await vi.waitFor(() => expect(render).toHaveBeenCalledOnce());
    expect(disconnect).toHaveBeenCalled();
    fixture.destroy();
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('recovers from a failed render when the reader retries', async () => {
    render.mockRejectedValueOnce(new Error('Chart unavailable'));
    const fixture = mount();
    intersect(true);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    });
    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(render).toHaveBeenCalledTimes(2));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
  });
});
