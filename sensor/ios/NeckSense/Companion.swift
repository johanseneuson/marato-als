import SwiftUI

/// The mascot with what it is saying in a bubble beside it.
struct Companion: View {
    let message: String
    var speaking = false

    var body: some View {
        HStack(alignment: .center, spacing: 8) {
            Mascot(speaking: speaking).frame(width: 92, height: 100)
            Text(message)
                .font(.title3.weight(.medium))
                .foregroundStyle(Color.ink)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
                .background(Color.canvas)
                .clipShape(RoundedRectangle(cornerRadius: 12))
        }
    }
}
