import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface RouteBoundaryProps {
  children: React.ReactNode;
  onGoHome?: () => void;
}

interface RouteBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Fix 3: কম্পোনেন্ট-স্তরের Error Boundary — কোনো স্ক্রিনে ত্রুটি হলে পুরো
 * অ্যাপ সাদা হয়ে হোমে ফিরবে না; বাংলায় ত্রুটি দেখাবে, "আবার চেষ্টা" করলে
 * শুধু ওই অংশের state রিসেট হবে (পেজ রিলোড নয়), "হোমে যান" হোমে নেবে।
 */
export class RouteBoundary extends React.Component<RouteBoundaryProps, RouteBoundaryState> {
  constructor(props: RouteBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): RouteBoundaryState {
    return { hasError: true, message: error.message || 'অপ্রত্যাশিত ত্রুটি হয়েছে।' };
  }

  componentDidCatch(error: Error): void {
    // eslint-disable-next-line no-console
    console.error('[RouteBoundary]', error);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-2xl bg-[#0B1F18] border border-red-500/30 p-6 space-y-4 text-center">
          <AlertTriangle className="w-8 h-8 text-red-300 mx-auto" />
          <div>
            <h2 className="text-sm font-semibold text-[#ECFDF5]">এই অংশটি খুলতে সমস্যা হয়েছে</h2>
            <p className="text-xs text-[#93B8AA] mt-1 break-words leading-relaxed">
              {this.state.message}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={this.handleRetry}
              className="min-h-[40px] px-4 rounded-xl bg-emerald-500 text-[#04120C] font-semibold text-xs cursor-pointer"
            >
              আবার চেষ্টা করুন
            </button>
            {this.props.onGoHome && (
              <button
                type="button"
                onClick={this.props.onGoHome}
                className="min-h-[40px] px-4 rounded-xl bg-[#102A21] border border-emerald-500/25 text-xs text-[#ECFDF5] cursor-pointer"
              >
                হোমে যান
              </button>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
